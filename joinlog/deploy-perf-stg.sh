#!/usr/bin/env bash
# Staging diagnostics only. Never target the production receiver, service account or events table.
set -euo pipefail
cd "$(dirname "$0")"
export CLOUDSDK_ACTIVE_CONFIG_NAME=palermo-drive
PROJECT=palermo-drive-bonnie
REGION=europe-west8
ACCOUNT=bonniestudiosdev@gmail.com
SERVICE=joinlog-stg
SA="$SERVICE@$PROJECT.iam.gserviceaccount.com"
TABLE=perf_stg
G=(gcloud --project="$PROJECT" --account="$ACCOUNT" --quiet)
Q=(bq --project_id="$PROJECT" --location="$REGION")
[[ $(gcloud config get account) = "$ACCOUNT" ]]
cargo test --locked
"${G[@]}" iam service-accounts describe "$SA" >/dev/null 2>&1 || "${G[@]}" iam service-accounts create "$SERVICE" --display-name='Staging performance ingestion'
"${G[@]}" projects add-iam-policy-binding "$PROJECT" --member="serviceAccount:$SA" --role=roles/bigquery.jobUser --condition=None >/dev/null
"${Q[@]}" query --use_legacy_sql=false "CREATE TABLE IF NOT EXISTS \`$PROJECT.joinlog.$TABLE\` (
 ts TIMESTAMP NOT NULL, payload STRING NOT NULL
) PARTITION BY DATE(ts) OPTIONS(partition_expiration_days=30)"
"${Q[@]}" add-iam-policy-binding --member="serviceAccount:$SA" --role="projects/$PROJECT/roles/joinlogWriter" "$PROJECT:joinlog.$TABLE" >/dev/null
FILTER="resource.type=\"cloud_run_revision\" AND resource.labels.service_name=\"$SERVICE\""
"${G[@]}" logging sinks describe _Default --format='value(exclusions.name)' | grep -qw "$SERVICE" ||
  "${G[@]}" logging sinks update _Default --add-exclusion="name=$SERVICE,filter=$FILTER,description=No request address logs for the staging performance service"
"${G[@]}" run deploy "$SERVICE" --source=. --region="$REGION" --service-account="$SA" --allow-unauthenticated \
  --execution-environment=gen1 --cpu=1 --memory=128Mi --concurrency=80 --min-instances=0 --max-instances=1 --timeout=15 --cpu-throttling \
  --set-env-vars="PROJECT=$PROJECT,DATASET=joinlog,TABLE=$TABLE,STORAGE_WRITE=1,LOCATION=$REGION,ORIGINS=https://stg.palermo-drive.it,DAILY_ROWS=3000,DAILY_REQS=9000,ADDR_BURST=16,ADDR_PER_MIN=15"
