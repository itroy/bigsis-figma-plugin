import { createController } from "./plugin/controller";

figma.showUI(__html__, { width: 380, height: 720, themeColors: true });

const controller = createController({
  variables: figma.variables,
  text: figma,
  styles: figma,
  page: () => figma.currentPage,
  root: figma.root,
  post: (message) => figma.ui.postMessage(message),
  commitUndo: () => figma.commitUndo(),
});

figma.ui.onmessage = controller.receive;
figma.on("selectionchange", controller.selectionChanged);
