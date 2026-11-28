import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import type { MirrorFiles } from './mirroredStorage';

/**
 * The mirror's files in the apps: `roadhaul/` in the app's own storage (@capacitor/filesystem's Data directory). In
 * the Android app that is `files/roadhaul/`, the folder Android's backup rules carry (res/xml/data_extraction_rules.xml,
 * backup_rules.xml); in the iPhone app it is in the app's Documents, which the phone's own backup keeps. The entry
 * point loads this module only in the apps.
 */
const FOLDER = 'roadhaul';

export const capacitorMirrorFiles: MirrorFiles = {
  async read(name) {
    try {
      const { data } = await Filesystem.readFile({ path: `${FOLDER}/${name}`, directory: Directory.Data, encoding: Encoding.UTF8 });
      return typeof data === 'string' ? data : await data.text();
    } catch {
      return null; // No file yet.
    }
  },
  async write(name, text) {
    await Filesystem.writeFile({ path: `${FOLDER}/${name}`, data: text, directory: Directory.Data, encoding: Encoding.UTF8, recursive: true });
  },
  async remove(name) {
    await Filesystem.deleteFile({ path: `${FOLDER}/${name}`, directory: Directory.Data }).catch(() => undefined);
  },
};
