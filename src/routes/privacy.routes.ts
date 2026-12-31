import type { FastifyInstance } from 'fastify';
import {
  stripExifHandler, exifViewerHandler, hashHandler, detectTypeHandler, passwordHandler, redactHandler,
} from '../controllers/privacy.controller.js';

export default async function privacyRoutes(app: FastifyInstance): Promise<void> {
  app.post('/strip-exif', stripExifHandler);
  app.post('/exif', exifViewerHandler);
  app.post('/hash', hashHandler);
  app.post('/file-type', detectTypeHandler);
  app.post('/password', passwordHandler);
  app.post('/redact', redactHandler);
}
