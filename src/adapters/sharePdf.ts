import { Barlow_400Regular } from '@expo-google-fonts/barlow/400Regular';
import { Barlow_700Bold } from '@expo-google-fonts/barlow/700Bold';
import { Asset } from 'expo-asset';
import { Directory, File, Paths } from 'expo-file-system';
import { printToFileAsync } from 'expo-print';
import { shareAsync } from 'expo-sharing';
import type { Timesheet } from '../core';

/** A4 in points */
const PAGE = { width: 595, height: 842 };

/**
 * Prints the Timesheet and opens the share sheet. Resolves once the sheet is closed, shared or not;
 * rejects when there is no PDF or no sheet.
 */
export async function sharePdf({ fileName, html }: Timesheet): Promise<void> {
  // The last PDF is kept until the next one: the app it went to may read it late
  const printed = new Directory(Paths.cache, 'Print'); // where expo-print writes
  const shared = new Directory(Paths.cache, 'Timesheet');
  for (const directory of [printed, shared]) if (directory.exists) directory.delete();

  const { uri } = await printToFileAsync({
    html: html.replace('</head>', `<style>${await fontFaces()}</style></head>`),
    ...PAGE,
    textZoom: 100, // or the phone's font size would scale the PDF
  });
  shared.create();
  const pdf = new File(shared, fileName);
  await new File(uri).move(pdf);
  await shareAsync(pdf.uri, { mimeType: 'application/pdf' });
}

/** Fonts bundled for the UI are out of the WebView's reach, so the page carries its own */
async function fontFaces(): Promise<string> {
  const faces = [
    [400, Barlow_400Regular],
    [700, Barlow_700Bold],
  ] as const;
  const rules = faces.map(async ([weight, font]) => {
    const { localUri } = await Asset.fromModule(font).downloadAsync();
    const data = await new File(localUri!).base64();
    return `@font-face { font-family: Barlow; font-weight: ${weight}; src: url(data:font/ttf;base64,${data}) }`;
  });
  return (await Promise.all(rules)).join('\n');
}
