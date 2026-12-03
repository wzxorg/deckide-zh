import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';

type PdfJsGlobal = typeof globalThis & { pdfjsLib?: typeof pdfjsLib };

// The official viewer bundle reads the API from globalThis at module scope.
(globalThis as PdfJsGlobal).pdfjsLib = pdfjsLib;

export { pdfjsLib };
