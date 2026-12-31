import type { FastifyInstance } from 'fastify';
import {
  imageCompressHandler, imageConvertHandler, imageResizeHandler,
  imageCropHandler, imageRotateHandler, imageWatermarkHandler, imageMemeHandler, imageToGifHandler,
  imageFromHtmlHandler, imageRawHandler, imageRemoveBgHandler,
  imgGrayscaleHandler, imgSepiaHandler, imgInvertHandler, imgNormalizeHandler, imgThresholdHandler, imgTintHandler, imgAdjustHandler,
  imgBlurHandler, imgSharpenHandler, imgMedianHandler, imgPixelateHandler, imgBlurRegionHandler,
  imgMirrorHandler, imgBorderHandler, imgRoundedHandler, imgTrimHandler,
  imgFlattenTransparencyHandler, imgExtractChannelHandler, imgReplaceColorHandler,
  imgFaviconHandler, imgAppIconsHandler, imgSocialHandler, imgPaletteHandler, imgHistogramHandler,
  imgLqipHandler, imgOptimizeHandler, imgBase64Handler, imgDaltonismHandler, imgContactSheetHandler, imgSpriteHandler,
} from '../controllers/image.controller.js';

export default async function imageRoutes(app: FastifyInstance): Promise<void> {
  app.post('/compress', imageCompressHandler);
  app.post('/convert', imageConvertHandler);
  app.post('/resize', imageResizeHandler);
  app.post('/crop', imageCropHandler);
  app.post('/rotate', imageRotateHandler);
  app.post('/watermark', imageWatermarkHandler);
  app.post('/meme', imageMemeHandler);
  app.post('/to-gif', imageToGifHandler);
  app.post('/from-html', imageFromHtmlHandler);
  app.post('/raw-to-jpg', imageRawHandler);
  app.post('/remove-bg', imageRemoveBgHandler);

  // Image (filtres couleur)
  app.post('/grayscale', imgGrayscaleHandler);
  app.post('/sepia', imgSepiaHandler);
  app.post('/invert', imgInvertHandler);
  app.post('/normalize', imgNormalizeHandler);
  app.post('/threshold', imgThresholdHandler);
  app.post('/tint', imgTintHandler);
  app.post('/adjust', imgAdjustHandler);

  // Image (lots B/C/D)
  app.post('/blur', imgBlurHandler);
  app.post('/sharpen', imgSharpenHandler);
  app.post('/median', imgMedianHandler);
  app.post('/pixelate', imgPixelateHandler);
  app.post('/blur-region', imgBlurRegionHandler);
  app.post('/mirror', imgMirrorHandler);
  app.post('/border', imgBorderHandler);
  app.post('/rounded', imgRoundedHandler);
  app.post('/trim', imgTrimHandler);
  app.post('/flatten-transparency', imgFlattenTransparencyHandler);
  app.post('/extract-channel', imgExtractChannelHandler);
  app.post('/replace-color', imgReplaceColorHandler);

  // Image (lots E/F/G)
  app.post('/favicon', imgFaviconHandler);
  app.post('/app-icons', imgAppIconsHandler);
  app.post('/social-crops', imgSocialHandler);
  app.post('/contact-sheet', imgContactSheetHandler);
  app.post('/sprite', imgSpriteHandler);
  app.post('/palette', imgPaletteHandler);
  app.post('/histogram', imgHistogramHandler);
  app.post('/base64', imgBase64Handler);
  app.post('/optimize', imgOptimizeHandler);
  app.post('/daltonism', imgDaltonismHandler);
  app.post('/lqip', imgLqipHandler);
}
