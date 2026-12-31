import type { FastifyInstance } from 'fastify';
import { generateQrHandler, generateBarcodeHandler, readQrHandler } from '../controllers/qr.controller.js';

export default async function qrRoutes(app: FastifyInstance): Promise<void> {
  app.post('/generate', generateQrHandler);
  app.post('/barcode', generateBarcodeHandler);
  app.post('/read', readQrHandler);
}
