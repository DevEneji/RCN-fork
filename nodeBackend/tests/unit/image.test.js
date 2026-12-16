'use strict';

const { hasSupportedImageSignature } = require('../../src/utils/image');

describe('image signature validation', () => {
  it('accepts PNG signatures', () => {
    expect(hasSupportedImageSignature(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe(true);
  });
  it('rejects a file with a spoofed extension or MIME type', () => {
    expect(hasSupportedImageSignature(Buffer.from('not an image'))).toBe(false);
  });
});
