import AssignedTracker from "../../../components/AssignedTracker";

export const metadata = { title: "Assigned squat set | RehabMirror" };

export default async function Page({ params }: { params: Promise<{ assignmentId: string }> }) {
  const { assignmentId } = await params;
  return <AssignedTracker key={assignmentId} id={assignmentId} />;
}
