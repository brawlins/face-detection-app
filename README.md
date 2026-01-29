# Face Detection App

This is a small web application that lets you label faces in an image, similar to functionality on FamilySearch. This was a two-fold experiment to try out:

- Vibe coding an app with an AI agent
- Using [face-api.js](https://github.com/justadudewhohacks/face-api.js/) to detect faces

NOTE: This is merely an experiment to try out face detection and is not meant to be production-ready. 

## Features

- Upload an image
- Auto detect faces with face-api.js
- Adjust face boxes (or add new ones) manually
- Label people with their names
- Switch to View mode to reveal tagged areas on hover
- Persistence in `localStorage`
- No server involved (runs locally in the browser)

## Tech Stack

- React + Vite
- Tailwind CSS
- [face-api.js](https://github.com/justadudewhohacks/face-api.js)

## Getting Started

1. Install dependencies

   ```bash
   npm install
   ```

2. Start the dev server

   ```bash
   npm run dev
   ```

3. View in your browser (Vite prints the local URL)

## Using the App

1. Upload an image

2. Detect faces (Edit mode)
   - Click “Auto Detect Faces”. Detected boxes appear in green.

3. Add or adjust boxes (Edit mode)
   - Click anywhere on the image to create a manual box (red).
   - Drag inside a box to move it; use the handles to resize.
   - Select a box to open the edit panel and enter a name.
   - Labeled boxes display with a yellow label and outline.
   - Use Delete to remove a selected box, or Delete All to clear all boxes and tags.
   - Press Escape to cancel editing the current selection.

4. View tagged faces (View mode)
   - Only saved/labeled faces are interactive.
   - Hover a face area (or a name in the “Tagged People” panel) to reveal the box and label.

Color legend:

- Green: Auto-detected, unlabeled
- Red: Manually added, unlabeled
- Yellow: Labeled and saved
