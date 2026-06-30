#!/bin/sh
mkdir -p logs
NAME="${HOSTNAME:-container}"
TIMESTAMP=$(date +"%Y-%m-%d_%H-%M-%S")
LOG_FILE="logs/${NAME}.${TIMESTAMP}.log"

echo "Starting server, logging to $LOG_FILE"
# Use unbuffered output for real-time logging
exec node server.js 2>&1 | tee -a "$LOG_FILE"
