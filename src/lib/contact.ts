export type ContactFields = {
  name: string;
  phone: string;
  email: string;
  message: string;
};

/** La clé Web3Forms est publique par conception : c'est elle qui choisit la boîte mail du salon. */
export async function sendContact({ name, phone, email, message }: ContactFields) {
  const response = await fetch("https://api.web3forms.com/submit", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      access_key: "790db21f-23b0-49c5-a32f-63d2322e509a",
      from_name: name,
      name,
      email: email || undefined, // Web3Forms s'en sert comme adresse de réponse.
      phone,
      message: `Nom: ${name}\nTéléphone: ${phone}\n${email ? `Email: ${email}\n` : ""}\n\nMessage:\n${message}`,
      subject: "Nouveau message de contact - Virginia Salon",
    }),
  });
  const result = await response.json();
  if (!result.success) throw new Error("Web3Forms a refusé le message");
}
