#!/bin/bash

# Build and package Chrome Extension for Web Store submission

echo "🚀 Building and packaging YouTube Playlist Power Manager extension..."

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Navigate to project directory
cd "$(dirname "$0")/.." || exit 1

# Step 1: Clean and build
echo -e "${YELLOW}Step 1: Building extension...${NC}"
npm run build

if [ $? -ne 0 ]; then
    echo -e "${RED}❌ Build failed. Please fix errors and try again.${NC}"
    exit 1
fi

# Step 2: Check if icons exist (warn if missing)
echo -e "${YELLOW}Step 2: Checking for icons...${NC}"
if [ ! -f "dist/icon-16.png" ] || [ ! -f "dist/icon-48.png" ] || [ ! -f "dist/icon-128.png" ]; then
    echo -e "${YELLOW}⚠️  Warning: Icon files missing. Extension will work but won't have proper icons.${NC}"
    echo "   Required icons:"
    echo "   - icon-16.png  (16x16 pixels)"
    echo "   - icon-48.png  (48x48 pixels)"
    echo "   - icon-128.png (128x128 pixels)"
    echo ""
    read -p "Continue without icons? (y/n): " -n 1 -r
    echo
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        exit 1
    fi
fi

# Step 3: Create package directory
echo -e "${YELLOW}Step 3: Creating package...${NC}"
PACKAGE_NAME="yt-playlist-extension-v1.0.0"
PACKAGE_DIR="packages"

# Create packages directory if it doesn't exist
mkdir -p "$PACKAGE_DIR"

# Remove old package if exists
if [ -f "$PACKAGE_DIR/$PACKAGE_NAME.zip" ]; then
    rm "$PACKAGE_DIR/$PACKAGE_NAME.zip"
fi

# Step 4: Create zip file
echo -e "${YELLOW}Step 4: Creating zip file...${NC}"
cd dist
zip -r "../$PACKAGE_DIR/$PACKAGE_NAME.zip" . \
    -x "*.DS_Store" \
    -x "__MACOSX/*" \
    -x "vite.svg"

cd ..

# Step 5: Verify package
if [ -f "$PACKAGE_DIR/$PACKAGE_NAME.zip" ]; then
    FILE_SIZE=$(du -h "$PACKAGE_DIR/$PACKAGE_NAME.zip" | cut -f1)
    echo -e "${GREEN}✅ Package created successfully!${NC}"
    echo ""
    echo "📦 Package details:"
    echo "   Location: $PACKAGE_DIR/$PACKAGE_NAME.zip"
    echo "   Size: $FILE_SIZE"
    echo ""
    echo "📋 Chrome Web Store Upload Instructions:"
    echo "   1. Go to https://chrome.google.com/webstore/devconsole"
    echo "   2. Click 'New Item' or update existing item"
    echo "   3. Upload the zip file: $PACKAGE_DIR/$PACKAGE_NAME.zip"
    echo "   4. Fill in store listing details:"
    echo "      - Add screenshots (1280x800 or 640x400)"
    echo "      - Add promotional images if needed"
    echo "      - Set categories and language"
    echo "   5. Submit for review"
    echo ""
    echo "⚠️  Important notes:"
    echo "   - First submission requires a one-time $5 developer fee"
    echo "   - Review usually takes 1-3 business days"
    echo "   - Make sure all OAuth scopes are justified in your listing"
else
    echo -e "${RED}❌ Failed to create package${NC}"
    exit 1
fi