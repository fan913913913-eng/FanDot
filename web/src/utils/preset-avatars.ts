import preset01 from '../../../assets/avatars/preset-01.jpg';
import preset02 from '../../../assets/avatars/preset-02.jpg';
import preset03 from '../../../assets/avatars/preset-03.jpg';
import preset04 from '../../../assets/avatars/preset-04.jpg';
import preset05 from '../../../assets/avatars/preset-05.jpg';
import preset06 from '../../../assets/avatars/preset-06.jpg';
import preset07 from '../../../assets/avatars/preset-07.jpg';
import preset08 from '../../../assets/avatars/preset-08.jpg';
import preset09 from '../../../assets/avatars/preset-09.jpg';
import preset10 from '../../../assets/avatars/preset-10.jpg';
import preset11 from '../../../assets/avatars/preset-11.jpg';
import preset12 from '../../../assets/avatars/preset-12.jpg';

/** Bundled avatar images offered when creating a Dot. Vite fingerprints them. */
export const PRESET_AVATARS: readonly string[] = [
  preset01,
  preset02,
  preset03,
  preset04,
  preset05,
  preset06,
  preset07,
  preset08,
  preset09,
  preset10,
  preset11,
  preset12,
];

export async function presetAvatarFile(url: string): Promise<File> {
  const response = await fetch(url);
  if (!response.ok) throw new Error('Failed to read the preset avatar');
  const blob = await response.blob();
  return new File([blob], 'preset-avatar.jpg', {
    type: blob.type || 'image/jpeg',
  });
}
