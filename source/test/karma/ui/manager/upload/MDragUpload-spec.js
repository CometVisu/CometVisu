/*
 * Copyright (c) 2026, Christian Mayer and the CometVisu contributors.
 *
 * This program is free software; you can redistribute it and/or modify it
 * under the terms of the GNU General Public License as published by the Free
 * Software Foundation; either version 3 of the License, or (at your option)
 * any later version.
 *
 * This program is distributed in the hope that it will be useful, but WITHOUT
 * ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
 * FITNESS FOR A PARTICULAR PURPOSE. See the GNU General Public License for
 * more details.
 *
 * You should have received a copy of the GNU General Public License along
 * with this program; if not, write to the Free Software Foundation, Inc.,
 * 59 Temple Place - Suite 330, Boston, MA  02111-1307, USA
 */

describe('dropping files into the manager', () => {
  let upload;

  beforeAll(async () => {
    await cv.TemplateEngine.getInstance().loadParts(['manager']);
  });

  beforeEach(() => {
    upload = cv.ui.manager.upload.MDragUpload;
    spyOn(cv.ui.manager.upload.UploadMgr.prototype, 'uploadFile');
    spyOn(cv.ui.manager.upload.UploadMgr.prototype, 'replaceFile');
    spyOn(cv.ui.manager.upload.UploadMgr.prototype, 'setFolder');
  });

  const files = [
    new File(['a'], 'visu_config_a.xml', { type: 'text/xml' }),
    new File(['b'], 'b.png', { type: 'image/png' }),
    new File(['c'], 'c.exe', { type: 'application/x-msdownload' })
  ];

  it('should upload all accepted files', () => {
    const { uploadFile, replaceFile, setFolder } = cv.ui.manager.upload.UploadMgr.prototype;
    const ev = { preventDefault: jasmine.createSpy('preventDefault'), dataTransfer: { files } };
    upload.onHtml5Drop(ev);

    expect(ev.preventDefault).toHaveBeenCalledTimes(1);
    expect(uploadFile.calls.allArgs()).toEqual([[files[0]], [files[1]]]);
    // configs belong into the root folder
    expect(setFolder.calls.allArgs().map(([folder]) => folder.getName())).toEqual(['.', 'media']);
    expect(replaceFile).not.toHaveBeenCalled();
  });

  it('should replace the content of a file', () => {
    const { uploadFile, replaceFile } = cv.ui.manager.upload.UploadMgr.prototype;
    const target = new cv.ui.manager.model.FileItem('old.png', 'media');
    upload.uploadFile(files[1], target);

    expect(replaceFile).toHaveBeenCalledOnceWith(files[1], target);
    expect(uploadFile).not.toHaveBeenCalled();
    target.dispose();
  });

  it('should only accept files', () => {
    const image = { kind: 'file', type: 'image/png', getAsFile: () => files[1] };
    const text = { kind: 'string', type: 'text/plain' };

    expect(upload.getFiles({ dataTransfer: { items: [text, image] } })).toEqual([files[1]]);
    expect(upload.hasDroppableFile({ dataTransfer: { items: [text] } })).toBeFalse();
    expect(upload.hasDroppableFile({ dataTransfer: { items: [image] } })).toBeTrue();
  });
});
