import {
  AudioFileIcon,
  CadFileIcon,
  DocsFileIcon,
  EmailFileIcon,
  ImageFileIcon,
  MapFileIcon,
  SheetFileIcon,
  SlidesFileIcon,
  VideoFileIcon,
  ZipFileIcon,
  type FileTypeIconComponent,
} from "./fileCategoryIcons";
import { PdfIcon } from "./PdfIcon";

export const FILE_CATEGORY_ICON_MAP: Record<string, FileTypeIconComponent> = {
  pdf: PdfIcon,
  sheet: SheetFileIcon,
  docs: DocsFileIcon,
  slides: SlidesFileIcon,
  cad: CadFileIcon,
  image: ImageFileIcon,
  zip: ZipFileIcon,
  video: VideoFileIcon,
  audio: AudioFileIcon,
  map: MapFileIcon,
  email: EmailFileIcon,
};
