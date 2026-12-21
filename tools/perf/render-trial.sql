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
-- Keep losses even when a phone never produces a driving window.
WITH events AS (
  SELECT JSON_VALUE(e,'$.vid') AS vid, JSON_VALUE(e,'$.chip') AS chip,
    JSON_VALUE(e,'$.browser') AS browser, JSON_VALUE(e,'$.t') AS t, e
  FROM joinlog.events, UNNEST(JSON_QUERY_ARRAY(perf)) e
  WHERE ts >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 7 DAY)
    AND version=@release AND device='phone'
    AND JSON_VALUE(e,'$.gpu')='mali' AND JSON_VALUE(e,'$.d')='phone'
    AND JSON_VALUE(e,'$.g')=@release
  QUALIFY ROW_NUMBER() OVER (PARTITION BY vid,JSON_VALUE(e,'$.seq') ORDER BY ts)=1
), visits AS (
  SELECT vid, MAX(chip) AS chip, MAX(browser) AS browser,
    render_arm(vid,@release) AS arm,
    LOGICAL_OR(t='lost') AS lost, LOGICAL_OR(t='error') AS failed,
    LOGICAL_OR(t='play') AS played
  FROM events GROUP BY vid
), drives AS (
  SELECT vid, SUM(INT64(PARSE_JSON(c)[4])) AS frames,
    SUM(INT64(PARSE_JSON(c)[5])) AS ms, SUM(INT64(PARSE_JSON(c)[8])) AS stalls,
    SUM(FLOAT64(PARSE_JSON(c)[11])*INT64(PARSE_JSON(c)[4])) AS pixels
  FROM events, UNNEST(JSON_QUERY_ARRAY(e,'$.cells')) c
  WHERE t='batch' AND JSON_VALUE(c,'$[2]')='1'
  GROUP BY vid
), probes AS (
  SELECT vid, AVG(SAFE_CAST(JSON_VALUE(e,'$.cpu') AS FLOAT64)) AS cpu,
    AVG(SAFE_CAST(JSON_VALUE(e,'$.draw') AS FLOAT64)) AS draw,
    AVG(SAFE_CAST(JSON_VALUE(e,'$.queueBusy') AS FLOAT64)) AS pending,
    AVG(SAFE_CAST(JSON_VALUE(e,'$.gpuMs') AS FLOAT64)) AS gpu_ms
  FROM events WHERE t='probe' AND JSON_VALUE(e,'$.kind')='random'
    AND JSON_VALUE(e,'$.mode')='1' GROUP BY vid
)
SELECT chip,browser,arm,COUNT(*) AS visits,COUNTIF(played) AS started,
  COUNTIF(lost) AS context_losses, COUNTIF(failed) AS errors,COUNT(ms) AS drivers,
  ROUND(SUM(ms)/60000,1) AS minutes,
  ROUND(SAFE_DIVIDE(SUM(frames)*1000,SUM(ms)),2) AS fps,
  ROUND(APPROX_QUANTILES(SAFE_DIVIDE(frames*1000,ms),100)[OFFSET(50)],2) AS median_visit_fps,
  ROUND(SAFE_DIVIDE(SUM(stalls)*60000,SUM(ms)),2) AS stalls_per_min,
  ROUND(SAFE_DIVIDE(SUM(pixels),SUM(frames))) AS avg_pixels,
  COUNT(cpu) AS sampled_visits,ROUND(AVG(cpu),1) AS cpu_ms,ROUND(AVG(draw),1) AS draw_ms,
  ROUND(AVG(pending),2) AS queue_busy_ratio,ROUND(AVG(gpu_ms),1) AS gpu_ms
FROM visits LEFT JOIN drives USING(vid) LEFT JOIN probes USING(vid)
WHERE arm IS NOT NULL
GROUP BY chip,browser,arm ORDER BY chip,browser,arm
