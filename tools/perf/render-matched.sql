-- Companion to render-trial.sql. BigQuery europe-west8, @release STRING.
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
  SELECT chip,browser,vid,SUBSTR(vid,1,1)>='8' AS candidate,
    INT64(c[0]) AS x, INT64(c[1]) AS z, INT64(c[3]) AS age,
    DIV(INT64(c[11]),250000) AS pixels, INT64(c[4]) AS frames,
    INT64(c[5]) AS ms, INT64(c[8]) AS stalls
  FROM batches, UNNEST(cells) raw, UNNEST([PARSE_JSON(raw)]) c
  WHERE INT64(c[2])=1 AND INT64(c[5])>0 AND INT64(c[11])>0
), per_visit AS (
  SELECT chip,browser,x,z,age,pixels,vid,candidate,
    SUM(ms) AS ms, SUM(frames)*1000/SUM(ms) AS fps,
    SUM(stalls)*60000/SUM(ms) AS stalls_per_min
  FROM samples GROUP BY chip,browser,x,z,age,pixels,vid,candidate
), covered AS (
  -- Exclude brief boundary crossings from per-visit rates.
  SELECT *, COUNTIF(candidate AND ms>=5000) OVER w AS n_test,
    COUNTIF(NOT candidate AND ms>=5000) OVER w AS n_base
  FROM per_visit WINDOW w AS (PARTITION BY chip,browser,x,z,age,pixels)
), weighted AS (
  -- Give both arms identical weight in a matched stratum, limited by
  -- the smaller number of visits. Keep all time for coverage reporting.
  SELECT *, IF(ms>=5000,LEAST(n_base,n_test)/IF(candidate,n_test,n_base),0) AS weight
  FROM covered
)
SELECT chip,browser,IF(candidate,'candidate','control') AS arm,
  COUNT(DISTINCT vid) AS drivers, COUNT(DISTINCT IF(weight>0,vid,NULL)) AS matched_drivers,
  ROUND(SUM(ms)/60000,1) AS minutes,
  ROUND(SUM(IF(weight>0,ms,0))/60000,1) AS matched_minutes,
  ROUND(SAFE_DIVIDE(SUM(weight*fps),SUM(weight)),2) AS matched_fps,
  ROUND(SAFE_DIVIDE(SUM(weight*stalls_per_min),SUM(weight)),2) AS matched_stalls_per_min
FROM weighted GROUP BY chip,browser,candidate ORDER BY chip,browser,candidate
