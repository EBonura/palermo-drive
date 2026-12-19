-- Reuse the dashboard's 500 m driving cells. Output only aggregate counts.
WITH reports AS (
 SELECT j, STRING(j.vid) id FROM joinlog.events, UNNEST(JSON_QUERY_ARRAY(SAFE.PARSE_JSON(perf))) j
 WHERE ts >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(),INTERVAL 24 HOUR)
 AND device='phone' AND STRING(j.t)='batch' AND INT64(j.v)=2
 QUALIFY ROW_NUMBER() OVER(PARTITION BY STRING(j.vid),INT64(j.seq) ORDER BY ts)=1
)
SELECT INT64(c[0]) x,INT64(c[1]) z,COUNT(DISTINCT id) visits,
 ROUND(SUM(INT64(c[5]))/60000,1) minutes,ROUND(1000*SUM(INT64(c[4]))/SUM(INT64(c[5])),1) fps,
 ROUND(SUM(INT64(c[6]))/1000) lost_s
FROM reports,UNNEST(JSON_QUERY_ARRAY(j.cells)) c WHERE INT64(c[2])=1
GROUP BY x,z HAVING visits>=5 AND minutes>=5 ORDER BY lost_s DESC LIMIT 12
