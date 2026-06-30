#!/bin/sh
# Fix for Next.js standalone mode missing client-reference-manifest files
# This is a known bug in Next.js 15+ with route groups

echo "Fixing standalone manifest files..."

STANDALONE_APP=".next/standalone/.next/server/app"
SOURCE_APP=".next/server/app"

# First, copy any missing manifest files from source to standalone
echo "Copying missing manifests from source build..."
find "$SOURCE_APP" -name '*_client-reference-manifest.js' | while read src_manifest; do
  # Get relative path
  rel_path="${src_manifest#$SOURCE_APP/}"
  dest_manifest="$STANDALONE_APP/$rel_path"
  dest_dir=$(dirname "$dest_manifest")
  
  if [ ! -f "$dest_manifest" ]; then
    echo "Copying: $rel_path"
    mkdir -p "$dest_dir"
    cp "$src_manifest" "$dest_manifest"
  fi
done

# Get a reference manifest (use root page manifest as template)
REF_MANIFEST="$STANDALONE_APP/page_client-reference-manifest.js"

if [ ! -f "$REF_MANIFEST" ]; then
  # Try to find any manifest as reference
  REF_MANIFEST=$(find "$STANDALONE_APP" -name '*_client-reference-manifest.js' | head -1)
  if [ -z "$REF_MANIFEST" ]; then
    echo "Warning: No reference manifest found"
    exit 0
  fi
fi

# Find all page.js files in route groups that are missing manifests
find "$STANDALONE_APP" -path '*\(*\)*' -name 'page.js' | while read page_file; do
  dir=$(dirname "$page_file")
  manifest_file="$dir/page_client-reference-manifest.js"
  
  if [ ! -f "$manifest_file" ]; then
    echo "Creating manifest for: $dir"
    cp "$REF_MANIFEST" "$manifest_file"
  fi
done

# Also handle route.js files in route groups (API routes)
find "$STANDALONE_APP" -path '*\(*\)*' -name 'route.js' | while read route_file; do
  dir=$(dirname "$route_file")
  manifest_file="$dir/route_client-reference-manifest.js"
  
  if [ ! -f "$manifest_file" ]; then
    # Use a route manifest as reference if available
    route_ref=$(find "$STANDALONE_APP/api" -name 'route_client-reference-manifest.js' | head -1)
    if [ -n "$route_ref" ]; then
      echo "Creating route manifest for: $dir"
      cp "$route_ref" "$manifest_file"
    fi
  fi
done

echo "Standalone manifest fix complete!"