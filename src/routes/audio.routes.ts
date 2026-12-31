import type { FastifyInstance } from 'fastify';
import { audioConvertHandler, audioCompressHandler, audioExtractHandler } from '../controllers/audio.controller.js';

export default async function audioRoutes(app: FastifyInstance): Promise<void> {
  app.post('/convert', audioConvertHandler);
  app.post('/compress', audioCompressHandler);
  app.post('/extract', audioExtractHandler);
}
