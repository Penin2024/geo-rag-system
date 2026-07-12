#!/bin/bash
# Start GeoLog AI Service
cd "$(dirname "$0")"
echo "Starting GeoLog AI Service on port 8000..."
python main.py
