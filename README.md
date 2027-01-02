<img src="https://raw.githubusercontent.com/whitebob5422-netizen/orbfin-lang/main/integrations/vscode/media/icon.png" alt="" width="96" height="96">

# Orbfin for Obsidian

**Build and edit Mermaid diagrams with the mouse, right in your notes. Add annotations, pictures and drawings that say what they mean.**

[日本語](README.ja.md) · [Try the editor in the browser](https://whitebob5422-netizen.github.io/orbfin-lang/)

![A flowchart built in a note, annotated, and annotations on a photograph](https://raw.githubusercontent.com/whitebob5422-netizen/orbfin-lang/main/integrations/vscode/demo/demo.gif)

The recording shows the same editor in VS Code.

## What you can do

- **Build a diagram.** In Live Preview, right-click and choose **Insert figure**, or run the command of the same name. Press + to add a connected part, drag a part to move it, and double-click to change its words.
- **Edit the Mermaid you already have.** Diagrams in your notes open in the same editor. The Mermaid text follows every action, and Ctrl+Z (⌘Z on a Mac) takes it back.
- **Annotate.** Right-click a part of a diagram to add a note, a number or a frame. Right-click a picture in a note and choose **Annotate this picture**. The picture file does not change.
- **Draw what Mermaid cannot**, such as floor plans and sketches of machines.
- **Show videos.** In Live Preview, paste a YouTube link on an empty line to get its thumbnail, and pull a corner to change the size. Right-click a link and choose **Look of the video** for link and thumbnail, thumbnail only or link only.
- **Save as a picture.** The button above a figure writes it to an SVG or PNG file among your attachments, with its annotations inside.

Everything is text in your note: Mermaid with comment lines that begin with `%% orbfin`, or a code block named `orbfin`. Without the plugin, the Mermaid diagrams still show, without the annotations.

Reading view and PDF export show the same figures. Figures inside quotes and callouts can be viewed but not edited.

## Good to know

- Obsidian draws Mermaid with its own renderer. This plugin draws it with Mermaid itself, so a diagram can look a little different. **Show Mermaid diagrams with Orbfin** in the settings of the plugin turns this off.
- Pictures can be PNG, JPEG or WebP.
- Editing is made for a mouse. Phones and tablets are not tested yet.
- The plugin has no account and no telemetry. The only network use is for thumbnails of YouTube links, which are loaded from YouTube (`i.ytimg.com`) when a note holds one. It reads and writes only files in your vault.

## Install by hand

Put `main.js`, `manifest.json` and `styles.css` in `.obsidian/plugins/orbfin/` in your vault, then turn on **Orbfin** under **Settings → Community plugins**.

## Licenses

Orbfin is under the MIT License. `main.js` contains [Mermaid](https://github.com/mermaid-js/mermaid) (MIT) and the packages it needs. Their licenses are at the end of that file.

Report a problem in the [issues of Orbfin](https://github.com/whitebob5422-netizen/orbfin-lang/issues).
