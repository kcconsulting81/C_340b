
import { SEO } from "@/components/SEO";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import { LocalStore } from "@/services/storage/LocalStore";
import React from "react";
import styles from "./AdminSettings.module.css";


// Simple password modal component
const PasswordModal = ({
  open,
  onSubmit,
  onCancel,
  label,
}: {
  open: boolean;
  onSubmit: (password: string) => void;
  onCancel: () => void;
  label: string;
}) => {
  const [password, setPassword] = useState("");
  if (!open) return null;
  return (
    <div className="password-modal-overlay">
      <div className="password-modal-content">
        <div className={styles.passwordModalContentBox}>
          <label>
            {label}
            <input
              type="password"
              autoFocus
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={styles.passwordInput}
            />
          </label>
          <div className={styles.passwordModalButtonRow}>
            <button onClick={onCancel} type="button">
              Cancel
            </button>
            <button
              onClick={() => {
                onSubmit(password);
                setPassword("");
              }}
              type="button"
              disabled={!password}
            >
              Submit
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

const AdminSettings = () => {
  const [passwordModal, setPasswordModal] = useState<{
    open: boolean;
    onSubmit?: (password: string) => void;
    onCancel?: () => void;
    label?: string;
  }>({ open: false });

  // Add state for keys and sizeKb
  const [keys, setKeys] = useState<number>(0);
  const [sizeKb, setSizeKb] = useState<number>(0);

  // Store restore context in state to allow async password entry
  const [restoreContext, setRestoreContext] = useState<{
    parsed: any;
    file: File | null;
    salt?: Uint8Array;
    iv?: Uint8Array;
    data?: Uint8Array;
  } | null>(null);

  // Derive a crypto key from password and salt using PBKDF2 and AES-GCM
  async function deriveKey(password: string, salt: ArrayBuffer): Promise<CryptoKey> {
    const enc = new TextEncoder();
    const keyMaterial = await window.crypto.subtle.importKey(
      "raw",
      enc.encode(password),
      { name: "PBKDF2" },
      false,
      ["deriveKey"]
    );
    return window.crypto.subtle.deriveKey(
      {
        name: "PBKDF2",
        salt,
        iterations: 100000,
        hash: "SHA-256",
      },
      keyMaterial,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"]
    );
  }

  const doRestore = async (file: File) => {
    const text = await file.text();
    let parsed: unknown;
    try { parsed = JSON.parse(text); } catch { alert("Invalid file"); return; }

    type EncryptedBackup = { v: 1; alg: "AES-GCM"; salt: number[]; iv: number[]; data: number[] };
    const isEncryptedBackup = (x: unknown): x is EncryptedBackup => {
      if (typeof x !== "object" || x === null || Array.isArray(x)) return false;
      const o = x as Record<string, unknown>;
      const vOk = o.v === 1;
      const algOk = o.alg === "AES-GCM";
      const saltOk = Array.isArray(o.salt) && (o.salt as unknown[]).every((n) => typeof n === "number");
      const ivOk = Array.isArray(o.iv) && (o.iv as unknown[]).every((n) => typeof n === "number");
      const dataOk = Array.isArray(o.data) && (o.data as unknown[]).every((n) => typeof n === "number");
      return vOk && algOk && saltOk && ivOk && dataOk;
    };
    const isPlainRecord = (x: unknown): x is Record<string, unknown> =>
      typeof x === "object" && x !== null && !Array.isArray(x);

    // Detect encrypted format
    if (isEncryptedBackup(parsed)) {
      setRestoreContext({
        parsed,
        file,
        salt: new Uint8Array(parsed.salt),
        iv: new Uint8Array(parsed.iv),
        data: new Uint8Array(parsed.data),
      });
      setPasswordModal({
        open: true,
        label: "Enter password to decrypt backup",
        onSubmit: async (pass: string) => {
          setPasswordModal({ open: false });
          try {
            const { salt, iv, data } = restoreContext!;
            if (!data || !iv) { alert("Missing encrypted data or IV."); setRestoreContext(null); return; }
            const saltArr = salt! as Uint8Array;
            const saltBuffer = saltArr.buffer.slice(saltArr.byteOffset, saltArr.byteOffset + saltArr.byteLength);
            const key = await deriveKey(pass, saltArr.buffer.slice(saltArr.byteOffset, saltArr.byteOffset + saltArr.byteLength));
            const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: iv as BufferSource }, key, data as BufferSource);
            let decrypted = JSON.parse(new TextDecoder().decode(new Uint8Array(plain)));
            if (!isPlainRecord(decrypted)) { alert("Invalid backup format"); setRestoreContext(null); return; }
            await LocalStore.importAll(decrypted);
            // Refresh state after import instead of reloading the page
            const dump = await LocalStore.exportAll();
            setKeys(Object.keys(dump).length);
            const bytes = new Blob([JSON.stringify(dump)]).size;
            setSizeKb(Math.round(bytes / 1024));
            alert("Backup restored into local data.");
            setRestoreContext(null);
          } catch (e) {
            alert("Decryption failed. Check your password or file.");
            setRestoreContext(null);
          }
        },
        onCancel: () => {
          setPasswordModal({ open: false });
          setRestoreContext(null);
        },
      });
      return;
    }
    if (!isPlainRecord(parsed)) { alert("Invalid backup format"); return; }
    await LocalStore.importAll(parsed as Record<string, unknown>);
    // Refresh state after import instead of reloading the page
    const dump = await LocalStore.exportAll();
    setKeys(Object.keys(dump).length);
    const bytes = new Blob([JSON.stringify(dump)]).size;
    setSizeKb(Math.round(bytes / 1024));
    alert("Backup restored into local data.");
  };

  const doClear = async () => {
    if (!confirm("This will remove all locally stored app data. Continue?")) return;
    await LocalStore.clearAll();
    // Refresh state after clearing instead of reloading the page
    setKeys(0);
    setSizeKb(0);
    alert("All local data cleared.");
  };

  // Add doBackup function to handle exporting backup
  const doBackup = async () => {
    const data = await LocalStore.exportAll();
    const nameBase = "eagle-eye-backup";
    // Ask if user wants to encrypt
    if (window.confirm("Encrypt backup with password? (Recommended)")) {
      setPasswordModal({
        open: true,
        label: "Enter password to encrypt backup",
        onSubmit: async (pass) => {
          setPasswordModal({ ...passwordModal, open: false, onSubmit: () => {} });
          if (!pass) return;
          const saltArr = crypto.getRandomValues(new Uint8Array(16));
          const iv = crypto.getRandomValues(new Uint8Array(12));
          const key = await deriveKey(pass, saltArr.buffer.slice(saltArr.byteOffset, saltArr.byteOffset + saltArr.byteLength));
          const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(JSON.stringify(data)));
          const payload = { v: 1, alg: "AES-GCM", salt: Array.from(saltArr), iv: Array.from(iv), data: Array.from(new Uint8Array(cipher)) };
          const encBlob = new Blob([JSON.stringify(payload)], { type: "application/json" });
          const encUrl = URL.createObjectURL(encBlob);
          const encA = document.createElement("a");
          encA.href = encUrl;
          encA.download = `${nameBase}.enc.json`;
          encA.click();
          URL.revokeObjectURL(encUrl);
        },
      });
      return;
    }
    // Plain backup
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${nameBase}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  useEffect(() => {
    // On mount, load stats
    (async () => {
      const dump = await LocalStore.exportAll();
      setKeys(Object.keys(dump).length);
      const bytes = new Blob([JSON.stringify(dump)]).size;
      setSizeKb(Math.round(bytes / 1024));
    })();
  }, []);

  return (
    <>
      <PasswordModal
        open={passwordModal.open}
        label={passwordModal.label || ""}
        onSubmit={passwordModal.onSubmit || (() => {})}
        onCancel={() => setPasswordModal({ ...passwordModal, open: false, onSubmit: () => {} })}
      />
      <main className="container py-8 space-y-6">
        <SEO title="Admin Settings | Mount Carmel 340B Platform" description="User controls and permissions." />
        
        <div className="flex items-center gap-4">
        <Link to="/">
          <Button variant="outline" size="sm">
            <ArrowLeft className="w-4 h-4 mr-2" />
            Return to Main Page
          </Button>
        </Link>
      </div>

      <h1 className="text-3xl font-heading">Admin Settings</h1>
      <section className="grid gap-4 md:grid-cols-2">
        <article className="p-4 border rounded-md bg-card">
          <h2 className="font-medium">Users & Roles</h2>
          <p className="text-sm text-muted-foreground">Manage user roles and permissions (coming soon).</p>
        </article>
        <article className="p-4 border rounded-md bg-card">
          <h2 className="font-medium">Data & Storage</h2>
          <p className="text-sm text-muted-foreground mb-3">Local storage keys: <b>{keys}</b> · approx size: <b>{sizeKb} KB</b></p>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={doBackup}>Export backup (JSON)</Button>
            <label className="inline-flex items-center gap-2 border rounded-md px-3 py-2 cursor-pointer">
              <input type="file" accept="application/json" className="hidden" onChange={(e) => e.target.files && doRestore(e.target.files[0])} />
              Restore from file
            </label>
            <Button variant="destructive" onClick={doClear}>Clear all data</Button>
          </div>
        </article>
      </section>
    </main>
    </>
  );
};

export default AdminSettings;
