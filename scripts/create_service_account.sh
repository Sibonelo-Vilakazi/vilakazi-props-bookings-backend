#!/usr/bin/env bash
set -euo pipefail

# Usage: ./create_service_account.sh PROJECT_ID SERVICE_ACCOUNT_ID OUTPUT_PATH
# Example: ./create_service_account.sh vilakazi-props-booking bnb-server-sa ./service-account.json

PROJECT_ID=${1:-}
SA_ID=${2:-bnb-server-sa}
OUT_PATH=${3:-./service-account.json}

if [[ -z "$PROJECT_ID" ]]; then
  echo "Usage: $0 PROJECT_ID [SERVICE_ACCOUNT_ID] [OUTPUT_PATH]"
  exit 1
fi

if ! command -v gcloud >/dev/null 2>&1; then
  echo "gcloud CLI not found. Install Google Cloud SDK first: https://cloud.google.com/sdk/docs/install"
  exit 2
fi

SA_EMAIL="$SA_ID@$PROJECT_ID.iam.gserviceaccount.com"

echo "Creating service account: $SA_EMAIL"
gcloud iam service-accounts create "$SA_ID" \
  --display-name="bnb backend service account" --project="$PROJECT_ID"

echo "Granting Firestore admin role to $SA_EMAIL"
gcloud projects add-iam-policy-binding "$PROJECT_ID" \
  --member="serviceAccount:$SA_EMAIL" --role="roles/firestore.admin" || true

echo "Creating key at: $OUT_PATH"
gcloud iam service-accounts keys create "$OUT_PATH" \
  --iam-account="$SA_EMAIL" --project="$PROJECT_ID"

echo "Created key file: $OUT_PATH"
echo "Move this file somewhere secure and add its path to FIREBASE_SERVICE_ACCOUNT_PATH environment variable."
echo "Example: export FIREBASE_SERVICE_ACCOUNT_PATH=\"$(realpath "$OUT_PATH")\""

echo "Done."
