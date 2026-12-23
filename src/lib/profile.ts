// Allowlist de campos do `profile` (JSON) que o próprio usuário pode gravar.
// Campos de permissão (cursosMensal, avaliacaoNeuropsicologicaLiberada, tags...)
// só podem ser alterados pelas rotas /api/admin/*.

const MAX_TEXT = 2000;
const MAX_ITEMS = 50;
const MAX_ITEM_TEXT = 100;

type FieldKind = "text" | "list" | "bool" | "image";

const PATIENT_FIELDS: Record<string, FieldKind> = {
  telefone: "text",
  dataNascimento: "text",
  genero: "text",
  endereco: "text",
  cidade: "text",
  estado: "text",
  cep: "text",
  photoUrl: "image",
};

const THERAPIST_FIELDS: Record<string, FieldKind> = {
  ...PATIENT_FIELDS,
  crp: "text",
  abordagens: "list",
  especialidades: "list",
  formacao: "text",
  experiencia: "text",
  bio: "text",
  valorConsulta: "text",
  aceitaOnline: "bool",
  aceitaPresencial: "bool",
};

// O que qualquer visitante pode ver de um terapeuta aprovado.
const PUBLIC_THERAPIST_FIELDS = [
  "especialidades", "abordagens", "abordagem", "formacao", "experiencia",
  "bio", "valorConsulta", "aceitaOnline", "aceitaPresencial",
];

// O que um terapeuta vinculado pode ver do paciente.
const LINKED_PATIENT_FIELDS = ["telefone", "dataNascimento", "genero", "cidade", "estado"];

type Profile = Record<string, any>;

const asObject = (value: unknown): Profile =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Profile) : {};

function clean(value: unknown, kind: FieldKind): unknown {
  switch (kind) {
    case "bool":
      return typeof value === "boolean" ? value : undefined;
    case "list":
      return Array.isArray(value)
        ? value
            .filter((v): v is string => typeof v === "string")
            .slice(0, MAX_ITEMS)
            .map((v) => v.trim().slice(0, MAX_ITEM_TEXT))
        : undefined;
    case "image":
      // O formato/tamanho é validado na rota com isSafeImageValue.
      return typeof value === "string" ? value.trim() : undefined;
    default:
      if (typeof value === "number") return String(value);
      return typeof value === "string" ? value.trim().slice(0, MAX_TEXT) : undefined;
  }
}

/** Filtra o profile enviado pelo usuário, mantendo só campos editáveis e válidos. */
export function pickEditableProfile(
  input: unknown,
  type: "paciente" | "profissional"
): Profile {
  const source = asObject(input);
  const fields = type === "profissional" ? THERAPIST_FIELDS : PATIENT_FIELDS;
  const result: Profile = {};
  for (const [key, kind] of Object.entries(fields)) {
    const value = clean(source[key], kind);
    if (value !== undefined) result[key] = value;
  }
  return result;
}

const pick = (input: unknown, keys: string[]): Profile => {
  const source = asObject(input);
  return Object.fromEntries(keys.filter((k) => k in source).map((k) => [k, source[k]]));
};

export const toPublicTherapistProfile = (profile: unknown) =>
  pick(profile, PUBLIC_THERAPIST_FIELDS);

export const toLinkedPatientProfile = (profile: unknown) =>
  pick(profile, LINKED_PATIENT_FIELDS);
