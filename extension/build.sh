#!/bin/sh
# Copy the shared filter into the extension and package it.
cd "$(dirname "$0")" || exit 1
cp ../CleanSocial/filter.js . && rm -f ../build/cleansocial.zip && mkdir -p ../build &&
  zip -q ../build/cleansocial.zip manifest.json filter.js && echo "built extension/ and build/cleansocial.zip"
