#!/bin/bash

# Create a log file to record what happened.
# The date command ensures we see a new entry for each attempt.
echo "--- SPY SCRIPT LAUNCHED AT $(date) ---" >> ./als_spy.log
echo "Received arguments: $@" >> ./als_spy.log
echo "----------------------------------------" >> ./als_spy.log

# Keep the script "running" for a short time so the client doesn't
# immediately think it crashed. This part is just for stability.
sleep 30