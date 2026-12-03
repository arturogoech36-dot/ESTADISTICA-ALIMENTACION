import React, { useState } from 'react';
import {
  Download,
  Monitor,
  CheckCircle2,
  X,
  ExternalLink,
  Copy,
  Check,
  Info,
  ShieldCheck,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  appsScriptUrl?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ appsScriptUrl }) => {
  const { isInstalled, installApp, hasPrompt } = usePWAInstall();
  const [showModal, setShowModal] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const currentUrl = typeof window !== 'undefined' ? window.location.origin : '';

  const handleButtonClick = async () => {
    if (hasPrompt) {
      const accepted = await installApp();
      if (!accepted) {
        setShowModal(true);
      }
    } else {
      setShowModal(true);
    }
  };

  const copyAppUrl = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(currentUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    }
  };

  return (
    <>
      {isInstalled ? (
        <button
          type="button"
          onClick={() => setShowModal(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#F5F5F7] dark:bg-[#1C1C1E] hover:bg-[#E8E8ED] dark:hover:bg-[#2C2C2E] text-[#1D1D1F] dark:text-[#F5F5F7] text-xs font-medium border border-black/[0.06] dark:border-white/[0.10] transition-colors cursor-pointer whitespace-nowrap"
          title="Aplicación instalada en modo Escritorio"
        >
          <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A] dark:text-[#30D158] shrink-0" />
          <span>App de Escritorio</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleButtonClick}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#F5F5F7] dark:bg-[#1C1C1E] hover:bg-[#E8E8ED] dark:hover:bg-[#2C2C2E] text-[#1D1D1F] dark:text-[#F5F5F7] text-xs font-medium border border-black/[0.06] dark:border-white/[0.10] transition-colors cursor-pointer whitespace-nowrap"
          title="Instalar como aplicación en el Escritorio o Barra de Tareas"
        >
          <Download className="w-3.5 h-3.5 text-[#0071E3] dark:text-[#2997FF]" />
          <span>Instalar App</span>
        </button>
      )}

      {/* Apple Installation Sheet Modal (Light & Dark) */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 dark:bg-black/75 backdrop-blur-md">
          <div className="relative w-full max-w-xl bg-white dark:bg-[#1C1C1E] border border-black/[0.08] dark:border-white/[0.12] rounded-3xl shadow-2xl p-6 sm:p-8 text-[#1D1D1F] dark:text-[#F5F5F7] overflow-hidden">
            <div className="flex items-start justify-between gap-4 mb-5">
              <div className="flex items-center gap-3.5">
                <div className="w-11 h-11 rounded-2xl bg-[#1D1D1F] dark:bg-[#F5F5F7] text-white dark:text-[#1D1D1F] flex items-center justify-center shrink-0">
                  <Monitor className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold tracking-[-0.02em] text-[#1D1D1F] dark:text-[#F5F5F7]">
                    Instalar en PC y Barra de Tareas
                  </h3>
                  <p className="text-xs text-[#6E6E73] dark:text-[#A1A1A6]">
                    Hospital Alto Hospicio · Bodega Tránsito Alimentos
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-2 rounded-full bg-[#F5F5F7] dark:bg-[#2C2C2E] text-[#6E6E73] dark:text-[#A1A1A6] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7] hover:bg-[#E8E8ED] dark:hover:bg-[#3A3A3C] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4 text-xs sm:text-sm">
              <div className="p-4 rounded-2xl bg-[#F5F5F7] dark:bg-[#242426] space-y-1.5">
                <div className="flex items-center gap-2 text-[#1D1D1F] dark:text-[#F5F5F7] font-semibold text-xs">
                  <Info className="w-4 h-4 text-[#0071E3] dark:text-[#2997FF] shrink-0" />
                  <span>¿Por qué instalar la App en tu PC?</span>
                </div>
                <p className="text-[#6E6E73] dark:text-[#A1A1A6] text-xs leading-relaxed">
                  Al instalar la aplicación como <strong className="text-[#1D1D1F] dark:text-[#F5F5F7]">PWA</strong>, se abre en su propia ventana limpia sin barras de navegación y la puedes <strong className="text-[#1D1D1F] dark:text-[#F5F5F7]">anclar en la barra de tareas de Windows</strong> para abrirla todos los días con un solo clic.
                </p>
              </div>

              {hasPrompt && (
                <div className="p-4 rounded-2xl bg-[#1D1D1F] dark:bg-[#000000] border border-transparent dark:border-white/[0.12] text-white flex flex-col sm:flex-row items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-white text-xs sm:text-sm">Instalación automática disponible</p>
                    <p className="text-xs text-white/70">Tu navegador permite instalar la app con 1 clic directo.</p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const done = await installApp();
                      if (done) setShowModal(false);
                    }}
                    className="w-full sm:w-auto px-4 py-2 rounded-full bg-[#0071E3] hover:bg-[#0077ED] text-white font-medium text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Instalar Ahora</span>
                  </button>
                </div>
              )}

              <div className="space-y-2.5">
                <h4 className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] text-xs flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#16A34A] dark:text-[#30D158]" />
                  Pasos en Google Chrome o Microsoft Edge
                </h4>

                <div className="space-y-2">
                  <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-[#F5F5F7] dark:bg-[#242426]">
                    <span className="flex items-center justify-center w-6 h-6 rounded-full bg-[#1D1D1F] dark:bg-[#F5F5F7] text-white dark:text-[#1D1D1F] font-semibold text-xs shrink-0 tabular-nums">
                      1
                    </span>
                    <div className="text-xs text-[#6E6E73] dark:text-[#A1A1A6] leading-relaxed">
                      <strong className="text-[#1D1D1F] dark:text-[#F5F5F7]">En la barra de direcciones</strong> (arriba a la derecha, junto a favoritos), busca el ícono de <strong className="text-[#1D1D1F] dark:text-[#F5F5F7]">Instalar aplicación</strong> (pantalla con flecha hacia abajo).
                    </div>
                  </div>

                  <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-[#F5F5F7] dark:bg-[#242426]">
                    <span className="flex items-center justify-center w-6 h-6 rounded-full bg-[#1D1D1F] dark:bg-[#F5F5F7] text-white dark:text-[#1D1D1F] font-semibold text-xs shrink-0 tabular-nums">
                      2
                    </span>
                    <div className="text-xs text-[#6E6E73] dark:text-[#A1A1A6] leading-relaxed">
                      O abre el menú de <strong className="text-[#1D1D1F] dark:text-[#F5F5F7]">tres puntos (⋮)</strong> &gt; selecciona <strong className="text-[#1D1D1F] dark:text-[#F5F5F7]">&quot;Instalar INVENTARIO ESTADISTICO...&quot;</strong> (en Edge: <em>Aplicaciones &gt; Instalar este sitio como aplicación</em>).
                    </div>
                  </div>

                  <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-[#F5F5F7] dark:bg-[#242426]">
                    <span className="flex items-center justify-center w-6 h-6 rounded-full bg-[#1D1D1F] dark:bg-[#F5F5F7] text-white dark:text-[#1D1D1F] font-semibold text-xs shrink-0 tabular-nums">
                      3
                    </span>
                    <div className="text-xs text-[#6E6E73] dark:text-[#A1A1A6] leading-relaxed">
                      Presiona <strong className="text-[#1D1D1F] dark:text-[#F5F5F7]">&quot;Instalar&quot;</strong>. Luego haz <strong className="text-[#1D1D1F] dark:text-[#F5F5F7]">clic derecho en su ícono de la barra de tareas</strong> y elige <strong className="text-[#1D1D1F] dark:text-[#F5F5F7]">&quot;Anclar a la barra de tareas&quot;</strong>.
                    </div>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-black/[0.08] dark:border-white/[0.10] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#6E6E73] dark:text-[#A1A1A6]">Enlace directo permanente</span>
                  <button
                    type="button"
                    onClick={copyAppUrl}
                    className="inline-flex items-center gap-1.5 text-xs text-[#0071E3] dark:text-[#2997FF] hover:text-[#0077ED] transition-colors font-medium cursor-pointer"
                  >
                    {copiedLink ? <Check className="w-3.5 h-3.5 text-[#16A34A] dark:text-[#30D158]" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedLink ? 'Copiado' : 'Copiar URL'}</span>
                  </button>
                </div>
                <div className="p-2.5 rounded-xl bg-[#F5F5F7] dark:bg-[#242426] border border-black/[0.06] dark:border-white/[0.08] font-mono text-[11px] text-[#6E6E73] dark:text-[#A1A1A6] truncate select-all">
                  {currentUrl}
                </div>
              </div>

              {appsScriptUrl && (
                <div className="p-3.5 rounded-2xl bg-[#F5F5F7] dark:bg-[#242426] border border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <span className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] block">Lanzador Google Apps Script</span>
                    <span className="text-[#6E6E73] dark:text-[#A1A1A6] text-[11px] block truncate">
                      Tu enlace /exec también redirige de inmediato a la aplicación.
                    </span>
                  </div>
                  <a
                    href={appsScriptUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3.5 py-1.5 rounded-full bg-[#1D1D1F] dark:bg-[#F5F5F7] hover:bg-black dark:hover:bg-white text-white dark:text-[#1D1D1F] font-medium text-xs flex items-center gap-1 shrink-0 transition-colors"
                  >
                    <span>Abrir /exec</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              )}
            </div>

            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="px-5 py-2 rounded-full bg-[#1D1D1F] dark:bg-[#F5F5F7] hover:bg-black dark:hover:bg-white text-white dark:text-[#1D1D1F] font-medium text-xs transition-colors cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
