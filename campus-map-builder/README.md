# Campus Map Builder Starter Kit

## Use the builder

Open `builder/index.html` in a browser. A first visit starts with a blank canvas. Use **Map tools** and **Scenery** to lay out the scene, then use **Building destinations** to add room, bathroom, and stall names by floor. The editor runs in the browser.

Use **Copy map JSON** to export your work. Save the copied text as `viewer/campus.scene.json` to build a viewer. You can also paste an exported scene into the editor’s **JSON** field and click **Import JSON**. **Set current as default** keeps the scene in that browser, so use the JSON file for backups and sharing.

## Add the tools to your project

Copy `builder/index.html` into your public files. Link to it or embed it with an iframe. The file contains the editor’s HTML, styles, and JavaScript.

```html
<iframe src="./builder/index.html"
  title="Campus map builder"
  style="width: 100%; height: 80vh; border: 0">
</iframe>
```

For the viewer, put your export at `viewer/campus.scene.json` and run both commands from the starter kit root with Node.js.

```sh
node viewer/build-map.cjs
node viewer/bundle-web.cjs
```

The first command compiles the scene to `viewer/web/map.json`. The second builds `viewer/index.html` with your map data embedded. Share or host that single file. You can also replace the iframe’s path and title to embed your viewer.

The source version in `viewer/web/` loads `map.json` next to its HTML when served by a web server. For a custom renderer, use the compiled JSON’s `objects`, `buildings`, and `frames` for map items, floor directories, and projected drawing geometry. The editable source is `viewer/campus.scene.json`.

## Host the guide and blank builder

The guide is available in the `builder-site` folder. Copy that folder’s contents to your static publishing root. For GitHub Pages, put the guide’s `index.html` at the root of the publishing source and select that branch and folder in **Settings → Pages**. Share the guide URL. [GitHub Pages publishing setup](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

The guide illustrates the workflow with BulSU Sarm screenshots. The starter builder and viewer contain an empty scene for your own project.
