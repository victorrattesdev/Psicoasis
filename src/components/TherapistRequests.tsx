"use client";

import { useEffect, useState } from "react";

type TherapistLink = {
  id: string;
  name: string;
  license: string | null;
  status: "PENDING" | "ACCEPTED" | "DECLINED";
};

const STATUS_TEXT: Record<TherapistLink["status"], string> = {
  PENDING: "Pediu acesso ao seu perfil",
  ACCEPTED: "Pode ver seu perfil",
  DECLINED: "Sem acesso ao seu perfil",
};

/** Pedidos de vínculo de psicólogos: o paciente autoriza, recusa ou revoga. */
export default function TherapistRequests({ userId }: { userId: string }) {
  const [links, setLinks] = useState<TherapistLink[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const url = `/api/users/${userId}/therapist-links`;

  useEffect(() => {
    let cancelled = false;
    fetch(url, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && Array.isArray(data?.links)) setLinks(data.links);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [url]);

  const respond = async (therapistId: string, accept: boolean) => {
    setBusyId(therapistId);
    setError("");
    try {
      const res = await fetch(url, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ therapistId, accept }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error);
      setLinks(data.links);
    } catch (e) {
      setError((e instanceof Error && e.message) || "Não foi possível salvar sua resposta.");
    } finally {
      setBusyId(null);
    }
  };

  if (links.length === 0) return null;

  return (
    <div className="bg-white rounded-lg p-6 shadow-sm border">
      <h3 className="text-lg font-semibold text-gray-900">Psicólogos e acesso ao seu perfil</h3>
      <p className="mt-1 text-sm text-gray-500">
        Quem você autorizar poderá ver seu nome, email, telefone, data de nascimento, gênero, cidade e estado.
      </p>
      <ul className="mt-4 space-y-3">
        {links.map((link) => (
          <li
            key={link.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-gray-200 p-4"
          >
            <div>
              <p className="font-medium text-gray-900">{link.name}</p>
              <p className="text-sm text-gray-500">
                {link.license ? `${link.license} · ` : ""}
                {STATUS_TEXT[link.status]}
              </p>
            </div>
            <div className="flex gap-2">
              {link.status !== "ACCEPTED" && (
                <button
                  type="button"
                  disabled={busyId !== null}
                  onClick={() => respond(link.id, true)}
                  className="rounded-lg bg-black px-4 py-2 text-sm font-semibold text-white hover:bg-gray-900 disabled:opacity-50"
                >
                  Autorizar
                </button>
              )}
              {link.status !== "DECLINED" && (
                <button
                  type="button"
                  disabled={busyId !== null}
                  onClick={() => respond(link.id, false)}
                  className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                >
                  {link.status === "ACCEPTED" ? "Revogar acesso" : "Recusar"}
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
      {error && (
        <p className="mt-3 text-sm text-red-600" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
