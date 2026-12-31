import type { FastifyInstance } from 'fastify';
import {
  mergeHandler, splitHandler, compressHandler, rotateHandler, cropPdfHandler,
  pageNumbersHandler, watermarkPdfHandler, organizeHandler, fromImagesHandler, splitAllHandler,
  toImagesHandler, pdfaHandler, repairHandler, protectHandler, unlockHandler,
  fromOfficeHandler, ocrHandler, compareHandler, toOfficeHandler, toPptxHandler, htmlToPdfHandler, fillFormHandler, signHandler,
  reverseHandler, evenOddHandler, duplicatePagesHandler, addBlankHandler, insertPdfHandler, stripMetaHandler, flattenHandler,
  nUpHandler, bookletHandler, headerFooterHandler, batesHandler,
  extractTextHandler, toMarkdownHandler, attachHandler,
} from '../controllers/pdf.controller.js';

export default async function pdfRoutes(app: FastifyInstance): Promise<void> {
  app.post('/merge', mergeHandler);
  app.post('/split', splitHandler);
  app.post('/split-all', splitAllHandler);
  app.post('/compress', compressHandler);
  app.post('/rotate', rotateHandler);
  app.post('/crop', cropPdfHandler);
  app.post('/page-numbers', pageNumbersHandler);
  app.post('/watermark', watermarkPdfHandler);
  app.post('/organize', organizeHandler);
  app.post('/from-images', fromImagesHandler);
  app.post('/to-images', toImagesHandler);
  app.post('/pdfa', pdfaHandler);
  app.post('/repair', repairHandler);
  app.post('/protect', protectHandler);
  app.post('/unlock', unlockHandler);
  app.post('/from-office', fromOfficeHandler);
  app.post('/to-office', toOfficeHandler);
  app.post('/to-pptx', toPptxHandler);
  app.post('/ocr', ocrHandler);
  app.post('/compare', compareHandler);
  app.post('/from-html', htmlToPdfHandler);
  app.post('/fill-form', fillFormHandler);
  app.post('/sign', signHandler);

  // PDF
  app.post('/reverse', reverseHandler);
  app.post('/even-odd', evenOddHandler);
  app.post('/duplicate', duplicatePagesHandler);
  app.post('/add-blank', addBlankHandler);
  app.post('/insert', insertPdfHandler);
  app.post('/strip-metadata', stripMetaHandler);
  app.post('/flatten', flattenHandler);

  // PDF
  app.post('/n-up', nUpHandler);
  app.post('/booklet', bookletHandler);
  app.post('/header-footer', headerFooterHandler);
  app.post('/bates', batesHandler);

  // PDF
  app.post('/extract-text', extractTextHandler);
  app.post('/to-markdown', toMarkdownHandler);
  app.post('/attach', attachHandler);
}
