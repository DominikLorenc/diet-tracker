import { AuthShell } from "@/app/_components/auth/AuthShell";
import { ConsentForm } from "@/app/_components/oauth/ConsentForm";

const features = [
  "Agent czyta Twój dziennik i cele",
  "Dodaje posiłki tylko za Twoją zgodą",
  "Dostęp odwołasz w profilu w każdej chwili",
];

export default async function OAuthConsent({
  searchParams,
}: {
  searchParams: Promise<{ request?: string }>;
}) {
  const { request } = await searchParams;
  return (
    <AuthShell
      title="Połącz aplikację"
      subtitle="Aplikacja prosi o dostęp do Twojego dziennika"
      features={features}
    >
      {request ? (
        <ConsentForm requestId={request} />
      ) : (
        <p role="alert" className="font-mono text-sm text-accent">
          Brak żądania połączenia. Zacznij łączenie jeszcze raz w Claude.
        </p>
      )}
    </AuthShell>
  );
}
