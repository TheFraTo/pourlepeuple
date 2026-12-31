import type { FastifyInstance } from 'fastify';
import {
  mdToPdfHandler, mdToDocxHandler, mdToEpubHandler, mdToHtmlHandler, convertHandler,
  csvToExcelHandler, excelToJsonHandler, jsonToExcelHandler,
  countHandler, caseHandler, diffHandler,
} from '../controllers/docs.controller.js';

export default async function docsRoutes(app: FastifyInstance): Promise<void> {
  app.post('/md-to-pdf', mdToPdfHandler);
  app.post('/md-to-docx', mdToDocxHandler);
  app.post('/md-to-epub', mdToEpubHandler);
  app.post('/md-to-html', mdToHtmlHandler);
  app.post('/convert', convertHandler);
  app.post('/csv-to-excel', csvToExcelHandler);
  app.post('/excel-to-json', excelToJsonHandler);
  app.post('/json-to-excel', jsonToExcelHandler);
  app.post('/count', countHandler);
  app.post('/case', caseHandler);
  app.post('/diff', diffHandler);
}
