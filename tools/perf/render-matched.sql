-- BigQuery, europe-west8. Pass @release STRING. Compare visits as assigned.
-- Only use releases with a known allocation. Update both reports together.
CREATE TEMP FUNCTION render_arm(vid STRING, release_id STRING) AS (
  CASE WHEN REGEXP_CONTAINS(vid,r'^[0-9a-f]{16}$') THEN
    CASE
      WHEN release_id IN ('0.5.513','0.5.514','0.5.515')
        THEN IF(SUBSTR(vid,1,1)>='8','candidate','control')
      WHEN release_id='0.5.516'
        THEN CASE MOD(CAST(CONCAT('0x',SUBSTR(vid,1,4)) AS INT64),3)
          WHEN 1 THEN 'depth' WHEN 2 THEN 'uniforms' ELSE 'control' END
    END
  END
);
-- Restrict driving comparisons to shared 500 m areas, play-age buckets
-- and similar pixel counts. No new collection or persistent identifiers.
-- Descriptive only. One visit can contribute to several strata and
-- the location reached may itself depend on rendering performance.
WITH batches AS (
  SELECT JSON_VALUE(e,'$.vid') AS vid, JSON_VALUE(e,'$.chip') AS chip,
    JSON_VALUE(e,'$.browser') AS browser, JSON_QUERY_ARRAY(e,'$.cells') AS cells
  FROM joinlog.events, UNNEST(JSON_QUERY_ARRAY(perf)) e
  WHERE ts >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 7 DAY)
    AND version=@release AND device='phone'
    AND JSON_VALUE(e,'$.gpu')='mali' AND JSON_VALUE(e,'$.d')='phone'
    AND JSON_VALUE(e,'$.g')=@release AND JSON_VALUE(e,'$.t')='batch'
    AND REGEXP_CONTAINS(JSON_VALUE(e,'$.vid'),r'^[0-9a-f]{16}$')
  QUALIFY ROW_NUMBER() OVER (PARTITION BY vid,JSON_VALUE(e,'$.seq') ORDER BY ts)=1
), samples AS (
  SELECT chip,browser,vid,render_arm(vid,@release) AS arm,
    INT64(c[0]) AS x, INT64(c[1]) AS z, INT64(c[3]) AS age,
    DIV(INT64(c[11]),250000) AS pixels, INT64(c[4]) AS frames,
    INT64(c[5]) AS ms, INT64(c[8]) AS stalls
  FROM batches, UNNEST(cells) raw, UNNEST([PARSE_JSON(raw)]) c
  WHERE INT64(c[2])=1 AND INT64(c[5])>0 AND INT64(c[11])>0
), per_visit AS (
  SELECT chip,browser,x,z,age,pixels,vid,arm,
    SUM(ms) AS ms, SUM(frames)*1000/SUM(ms) AS fps,
    SUM(stalls)*60000/SUM(ms) AS stalls_per_min
  FROM samples GROUP BY chip,browser,x,z,age,pixels,vid,arm
), pairs AS (
  -- Control visits enter each comparison separately. A shared location
  -- need only have control visits and visits from the arm being compared.
  SELECT v.*, comparison, arm=comparison AS candidate
  FROM per_visit v, UNNEST(IF(@release='0.5.516',['depth','uniforms'],['candidate'])) comparison
  WHERE arm='control' OR arm=comparison
), covered AS (
  -- Exclude brief boundary crossings from per-visit rates.
  SELECT *, COUNTIF(candidate AND ms>=5000) OVER w AS n_test,
    COUNTIF(NOT candidate AND ms>=5000) OVER w AS n_base
  FROM pairs WINDOW w AS (PARTITION BY comparison,chip,browser,x,z,age,pixels)
), weighted AS (
  -- Give both arms identical weight in a matched stratum, limited by
  -- the smaller number of visits. Keep all time for coverage reporting.
  SELECT *, IF(ms>=5000,LEAST(n_base,n_test)/IF(candidate,n_test,n_base),0) AS weight
  FROM covered
)
SELECT chip,browser,comparison,arm,
  COUNT(DISTINCT vid) AS drivers, COUNT(DISTINCT IF(weight>0,vid,NULL)) AS matched_drivers,
  ROUND(SUM(ms)/60000,1) AS minutes,
  ROUND(SUM(IF(weight>0,ms,0))/60000,1) AS matched_minutes,
  ROUND(SAFE_DIVIDE(SUM(weight*fps),SUM(weight)),2) AS matched_fps,
  ROUND(SAFE_DIVIDE(SUM(weight*stalls_per_min),SUM(weight)),2) AS matched_stalls_per_min
FROM weighted GROUP BY chip,browser,comparison,arm ORDER BY chip,browser,comparison,arm
