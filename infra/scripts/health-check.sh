#!/usr/bin/env sh
set -eu

API_BASE_URL="${API_BASE_URL:-http://localhost:4000/api/v1}"

curl --fail --silent --show-error "$API_BASE_URL/health"
printf '\n'
