import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { Platform } from 'react-native';

import { track } from '@/lib/analytics';

import { buildTripHtml, pdfFileName, type TripPdfInput } from '../pdf/buildTripHtml';
import { downloadTripPdf, shareTripPdf } from '../pdf/exportTripPdf';

export type PdfAction = 'download' | 'share';

/** `true` when the PDF went straight to Downloads. */
const EXPORTS: Record<PdfAction, (html: string, fileName: string) => Promise<boolean | void>> = {
  download: downloadTripPdf,
  share: shareTripPdf,
};

/**
 * iOS presents the share sheet from the top view controller: started while the choice sheet is
 * still closing, it is dismissed along with it. There we wait for the modal to be gone.
 */
const WAITS_FOR_DISMISS = Platform.OS === 'ios';

/**
 * The PDF of the saved itinerary (never an edit draft): a sheet to pick between downloading and
 * sharing it, then the export.
 */
export function useTripPdf(input: TripPdfInput | null) {
  const [isChoosing, setIsChoosing] = useState(false);
  /** The action picked, waiting for the sheet to close (iOS). */
  const [pending, setPending] = useState<PdfAction | null>(null);
  const exporting = useMutation({
    mutationFn: ({ action, pdf }: { action: PdfAction; pdf: TripPdfInput }) =>
      EXPORTS[action](buildTripHtml(pdf), pdfFileName(pdf.trip.destination)),
    onSuccess: (_data, { action }) => track('trip_pdf_downloaded', { action }),
  });

  const start = (action: PdfAction) => {
    if (input) exporting.mutate({ action, pdf: input });
  };

  return {
    isChoosing,
    choose: () => {
      exporting.reset();
      setIsChoosing(true);
    },
    dismiss: () => setIsChoosing(false),
    run: (action: PdfAction) => {
      setIsChoosing(false);
      if (WAITS_FOR_DISMISS) setPending(action);
      else start(action);
    },
    /** The sheet's modal is gone (iOS): the picked export can present its own sheet. */
    dismissed: () => {
      if (!pending) return;
      setPending(null);
      start(pending);
    },
    isExporting: exporting.isPending || pending !== null,
    savedMessage: exporting.data === true ? 'PDF enregistré dans Téléchargements.' : null,
    errorMessage: exporting.isError
      ? 'Impossible de créer le PDF. Réessaie dans un instant.'
      : null,
  };
}
