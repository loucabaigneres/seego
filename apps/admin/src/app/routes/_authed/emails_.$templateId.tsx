import { createFileRoute } from '@tanstack/react-router';
import { EditionEditor } from '@/features/emails/components/EditionEditor';

export const Route = createFileRoute('/_authed/emails_/$templateId')({
  component: EditionEditorPage,
});

function EditionEditorPage() {
  const { templateId } = Route.useParams();
  return <EditionEditor templateId={templateId} />;
}
