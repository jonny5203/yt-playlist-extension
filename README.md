# YouTube Playlist Power Manager

## Loading the Extension in Chrome

To load this extension in Chrome, follow these steps:

1. Build the project:
   ```bash
   npm run build
   ```

2. Open Chrome and navigate to `chrome://extensions/`

3. Enable "Developer mode" in the top right corner

4. Click "Load unpacked"

5. Navigate to and select the **dist** folder:
   ```
   /home/jonny/projects/yt-playlist-extension/yt-playlist-extension/dist
   ```
   **Important**: Select the **dist** folder, not the root folder!

6. The extension should now be loaded and working correctly

## Why the dist folder?

The dist folder contains the compiled files that Chrome can properly load:
- Generated sidepanel.html with correct JavaScript references
- Compiled JavaScript files
- Compiled CSS files
- All necessary extension files (manifest.json, background.js, etc.)

The root folder contains source files that Chrome cannot directly load as module scripts:
- TypeScript files (.tsx) have MIME type "application/octet-stream"
- Chrome expects JavaScript files (.js) with MIME type "application/javascript"

## Development

To run the development server:
```bash
npm run dev
```

Note: The development server is for testing in a regular browser, not for loading as a Chrome extension.