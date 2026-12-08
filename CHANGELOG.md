# glassen

## 0.2.0

### Minor Changes

- faa80fd: Paint DOM content live with HTML-in-Canvas in Chrome and Edge 157+. React children use it by default (`capture`), falling back to snapshots in other browsers and for lens children with controls. `glassen/html` adds `createHTMLSource` for plain JavaScript, and surfaces now expose their `canvas`.
