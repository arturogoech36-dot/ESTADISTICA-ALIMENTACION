import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Upload,
  FileText,
  CheckCircle2,
  Plus,
  Trash2,
  Sparkles,
  AlertCircle,
  FileCheck,
  Save,
  Camera,
  CameraOff,
  RefreshCw,
  SwitchCamera,
  Sliders,
  Check,
  FileUp,
  Hash,
  Smartphone,
  RotateCcw,
  Calculator,
} from 'lucide-react';
import { InventoryItem, DocumentType } from '../types';
import { MASTER_CATALOG } from '../data/masterCatalog';

interface DocumentScannerProps {
  onSaveItems: (items: Omit<InventoryItem, 'id'>[]) => void;
  onNavigateToTable: () => void;
  onNavigateToOrders?: () => void;
  existingOrders?: InventoryItem[];
}

interface ScannedLineItem {
  id: string;
  producto: string;
  unidadMedida: string;
  cantidad: number;
  quienRecibe: string;
  fechaVencimiento: string;
  valorUnitario: number;
  porcentajeIva: number;
  valorTotal: number;
  observaciones: string;
}

type ScanInputMode = 'DOCUMENT' | 'CAMERA';

export const DocumentScanner: React.FC<DocumentScannerProps> = ({
  onSaveItems,
  onNavigateToTable,
  onNavigateToOrders,
  existingOrders = [],
}) => {
  const uniqueExistingOCs = useMemo(() => {
    const set = new Set<string>();
    existingOrders.forEach((item) => {
      if (item.numeroOrdenCompra && item.numeroOrdenCompra.trim()) {
        set.add(item.numeroOrdenCompra.trim());
      }
      if (
        item.tipoDocumento === 'ORDEN_COMPRA' &&
        item.numeroDocumento &&
        item.numeroDocumento.trim()
      ) {
        set.add(item.numeroDocumento.trim());
      }
    });
    return Array.from(set).sort();
  }, [existingOrders]);

  const [scanMode, setScanMode] = useState<ScanInputMode>('DOCUMENT');
  const [documentType, setDocumentType] = useState<DocumentType>('FACTURA');

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [fileMimeType, setFileMimeType] = useState<string>('image/jpeg');
  const [pdfFileName, setPdfFileName] = useState<string | null>(null);
  const [pdfFileSize, setPdfFileSize] = useState<string | null>(null);

  const [isScanning, setIsScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [scanSuccess, setScanSuccess] = useState(false);

  const [isCameraActive, setIsCameraActive] = useState(false);
  const [isCameraLoading, setIsCameraLoading] = useState(false);
  const [cameraFacingMode, setCameraFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [capturedPhotoUrl, setCapturedPhotoUrl] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const nativeCameraInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);

  const [docHeader, setDocHeader] = useState({
    fecha: new Date().toISOString().split('T')[0],
    tipoDocumento: 'FACTURA' as DocumentType,
    numeroDocumento: '',
    numeroOrdenCompra: '',
    proveedor: '',
    quienRecibe: 'Arturo Gómez Echegoyen (Bodega Tránsito)',
    montoNetoDocumento: 0,
    montoIvaDocumento: 0,
    montoTotalDocumento: 0,
  });

  const [scannedItems, setScannedItems] = useState<ScannedLineItem[]>([]);
  const [taxMode, setTaxMode] = useState<'CON_IVA_INCLUIDO' | 'NETO_MAS_IVA'>('CON_IVA_INCLUIDO');

  const stopCamera = () => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsCameraActive(false);
    setIsCameraLoading(false);
  };

  const startCamera = async (facing: 'environment' | 'user' = cameraFacingMode) => {
    setCameraError(null);
    setIsCameraLoading(true);
    stopCamera();

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error(
          'El navegador no soporta streaming directo de video. Usa la opción "Abrir Cámara del Dispositivo".'
        );
      }

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facing },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });
      } catch (firstErr) {
        console.warn('Fallback a restricciones básicas de cámara:', firstErr);
        stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false,
        });
      }

      mediaStreamRef.current = stream;
      setIsCameraActive(true);
      setCameraFacingMode(facing);
      setIsCameraLoading(false);
    } catch (err: any) {
      console.error('Error iniciando cámara:', err);
      setIsCameraLoading(false);
      setIsCameraActive(false);
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        setCameraError(
          'Permiso de cámara bloqueado. Habilita los permisos o usa "Abrir Cámara del Dispositivo" para capturar la foto.'
        );
      } else {
        setCameraError(
          `No se pudo inicializar la cámara web (${err.message || 'Dispositivo no disponible'}). Puedes usar "Abrir Cámara del Dispositivo" o subir el archivo.`
        );
      }
    }
  };

  useEffect(() => {
    if (isCameraActive && videoRef.current && mediaStreamRef.current) {
      videoRef.current.srcObject = mediaStreamRef.current;
      videoRef.current.play().catch((e) => console.log('Video play stream:', e));
    }
  }, [isCameraActive]);

  const toggleCameraFacing = () => {
    const newFacing = cameraFacingMode === 'environment' ? 'user' : 'environment';
    startCamera(newFacing);
  };

  const capturePhoto = () => {
    if (!videoRef.current) return;

    const video = videoRef.current;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext('2d');

    if (ctx) {
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const photoDataUrl = canvas.toDataURL('image/jpeg', 0.92);
      setCapturedPhotoUrl(photoDataUrl);
      setPreviewUrl(photoDataUrl);
      setFileMimeType('image/jpeg');
      setSelectedFile(null);
      setPdfFileName(null);
      setScanSuccess(false);
      stopCamera();
    }
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  const handleModeChange = (mode: ScanInputMode) => {
    setScanMode(mode);
    setScanError(null);
    if (mode !== 'CAMERA') {
      stopCamera();
    } else {
      if (!capturedPhotoUrl && !isCameraActive) {
        startCamera(cameraFacingMode);
      }
    }
  };

  const handleFileSelect = (file: File) => {
    setSelectedFile(file);
    setScanError(null);
    setScanSuccess(false);
    setCapturedPhotoUrl(null);

    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    const mime = isPdf ? 'application/pdf' : file.type || 'image/jpeg';
    setFileMimeType(mime);

    if (isPdf) {
      setPdfFileName(file.name);
      setPdfFileSize((file.size / (1024 * 1024)).toFixed(2) + ' MB');
    } else {
      setPdfFileName(null);
      setPdfFileSize(null);
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      setPreviewUrl(reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  const handleNativeCameraCapture = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      handleFileSelect(file);
      setCapturedPhotoUrl(null);
      stopCamera();
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileSelect(e.dataTransfer.files[0]);
    }
  };

  const optimizeImageForOcr = async (dataUrl: string, mime: string): Promise<string> => {
    if (mime === 'application/pdf' || !dataUrl.startsWith('data:image/')) {
      return dataUrl;
    }

    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        try {
          const MAX_DIM = 1600;
          let width = img.naturalWidth || img.width;
          let height = img.naturalHeight || img.height;

          if (width <= MAX_DIM && height <= MAX_DIM && dataUrl.length < 350 * 1024) {
            resolve(dataUrl);
            return;
          }

          if (width > MAX_DIM || height > MAX_DIM) {
            if (width > height) {
              height = Math.round((height * MAX_DIM) / width);
              width = MAX_DIM;
            } else {
              width = Math.round((width * MAX_DIM) / height);
              height = MAX_DIM;
            }
          }

          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(dataUrl);
            return;
          }

          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);

          const optimized = canvas.toDataURL('image/jpeg', 0.82);
          resolve(optimized);
        } catch (e) {
          console.warn('Image optimization skipped:', e);
          resolve(dataUrl);
        }
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    });
  };

  const executeAiScan = async (base64Data: string, mime: string) => {
    setIsScanning(true);
    setScanError(null);
    let isTimedOut = false;

    try {
      let payloadData = base64Data;
      let targetMime = mime;
      if (mime !== 'application/pdf' && base64Data.startsWith('data:image/')) {
        payloadData = await optimizeImageForOcr(base64Data, mime);
        const mimeMatch = payloadData.match(/^data:([^;]+);base64,/);
        targetMime = mimeMatch ? mimeMatch[1] : mime;
      }

      const controller = new AbortController();
      const timeoutId = setTimeout(() => {
        isTimedOut = true;
        try {
          controller.abort(new DOMException('Tiempo de espera agotado al escanear', 'AbortError'));
        } catch {
          controller.abort();
        }
      }, 115000);

      let response: Response;
      try {
        response = await fetch('/api/scan-document', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageBase64: payloadData,
            mimeType: targetMime,
            documentHint: documentType,
          }),
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timeoutId);
      }

      if (!response) {
        throw new Error('No se pudo establecer conexión con el servidor de escaneo.');
      }

      const rawText = await response.text();
      let resData: any = null;
      try {
        resData = rawText ? JSON.parse(rawText) : null;
      } catch (parseErr) {
        console.error(
          'Respuesta no JSON del servidor de escaneo:',
          response.status,
          rawText.slice(0, 300),
          parseErr
        );
        throw new Error(
          'El servidor devolvió una respuesta incompleta o inválida. Por favor haz clic en "Reintentar Escaneo".'
        );
      }

      if (!response.ok || !resData || !resData.success || !resData.data) {
        throw new Error(
          resData?.error ||
            `Error en el servidor (${response.status}). Por favor haz clic en "Reintentar Escaneo".`
        );
      }

      const data = resData.data;
      const detectedType = (data.tipoDocumento as DocumentType) || documentType;
      const detectedNumDoc =
        data.numeroDocumento || `DOC-${Math.floor(1000 + Math.random() * 9000)}`;
      const detectedNumOC =
        data.numeroOrdenCompra || (detectedType === 'ORDEN_COMPRA' ? detectedNumDoc : '');

      const docNeto = Number(data.montoNetoDocumento) || 0;
      const docIva = Number(data.montoIvaDocumento) || 0;
      const docTotal = Number(data.montoTotalDocumento) || 0;

      setDocHeader({
        fecha: data.fecha || new Date().toISOString().split('T')[0],
        tipoDocumento: detectedType,
        numeroDocumento: detectedNumDoc,
        numeroOrdenCompra: detectedNumOC,
        proveedor: data.proveedor || 'Proveedor Detectado',
        quienRecibe: data.quienRecibe || 'Arturo Gómez Echegoyen (Bodega Tránsito)',
        montoNetoDocumento: docNeto,
        montoIvaDocumento: docIva,
        montoTotalDocumento: docTotal,
      });

      const parseChileanNum = (v: any): number => {
        if (typeof v === 'number') return isNaN(v) ? 0 : v;
        if (!v) return 0;
        let str = String(v).trim().replace(/[$CLP\s]/gi, '');
        if (!str) return 0;
        if ((str.match(/\./g) || []).length > 1) {
          str = str.replace(/\./g, '');
        } else if (str.includes('.') && str.includes(',')) {
          str = str.replace(/\./g, '').replace(',', '.');
        } else if (str.includes('.')) {
          if (/\.\d{3}$/.test(str)) {
            str = str.replace(/\./g, '');
          }
        } else if (str.includes(',')) {
          str = str.replace(',', '.');
        }
        const num = parseFloat(str);
        return isNaN(num) ? 0 : num;
      };

      const rawLinesSum = Array.isArray(data.items)
        ? data.items.reduce((s: number, it: any) => s + parseChileanNum(it.valorTotal), 0)
        : 0;

      if (detectedType === 'FACTURA') {
        if (data.valoresYaIncluyenIva === false) {
          setTaxMode('NETO_MAS_IVA');
        } else if (docNeto > 0 && Math.abs(rawLinesSum - docNeto) <= Math.max(50, docNeto * 0.04)) {
          setTaxMode('NETO_MAS_IVA');
        } else if (
          docTotal > 0 &&
          rawLinesSum > 0 &&
          Math.abs(Math.round(rawLinesSum * 1.19) - docTotal) <= Math.max(150, docTotal * 0.05)
        ) {
          setTaxMode('NETO_MAS_IVA');
        } else {
          setTaxMode('CON_IVA_INCLUIDO');
        }
      } else if (data.valoresYaIncluyenIva === false) {
        setTaxMode('NETO_MAS_IVA');
      } else {
        setTaxMode('CON_IVA_INCLUIDO');
      }

      if (data.items && Array.isArray(data.items)) {
        const formattedItems: ScannedLineItem[] = data.items.map((it: any, index: number) => {
          let cant = parseChileanNum(it.cantidad);
          let valUnit = parseChileanNum(it.valorUnitario);
          const iva = it.porcentajeIva !== undefined ? parseChileanNum(it.porcentajeIva) : 19;
          let total = parseChileanNum(it.valorTotal);

          if (cant <= 0 && valUnit > 0 && total > 0) {
            cant = Math.round(total / valUnit) || 1;
          } else if (cant <= 0) {
            cant = 1;
          }

          if (total <= 0 && valUnit > 0 && cant > 0) {
            total = Math.round(cant * valUnit);
          } else if (valUnit <= 0 && total > 0 && cant > 0) {
            valUnit = Math.round(total / cant);
          }

          return {
            id: `scan-item-${index}-${Date.now()}`,
            producto: it.producto || 'Producto Genérico',
            unidadMedida: it.unidadMedida || 'unidad',
            cantidad: cant,
            quienRecibe: data.quienRecibe || 'Arturo Gómez Echegoyen (Bodega Tránsito)',
            fechaVencimiento: it.fechaVencimiento || '',
            valorUnitario: valUnit,
            porcentajeIva: iva,
            valorTotal: total,
            observaciones: it.observaciones || 'Extraído vía Escáner IA',
          };
        });
        setScannedItems(formattedItems);
      } else {
        setScannedItems([]);
      }

      setScanSuccess(true);
    } catch (err: any) {
      console.error('Scan error:', err);
      let errorMsg = err?.message || 'Ocurrió un error al procesar el documento con la IA.';

      const isAbortOrTimeout =
        isTimedOut ||
        err?.name === 'AbortError' ||
        errorMsg.includes('aborted') ||
        errorMsg.includes('signal is aborted') ||
        errorMsg.includes('Timeout') ||
        errorMsg.includes('Tiempo de espera');

      const isNetwork =
        errorMsg.includes('Failed to fetch') ||
        errorMsg.includes('NetworkError') ||
        errorMsg.includes('Load failed');

      if (isAbortOrTimeout) {
        errorMsg =
          'El escaneo tardó más de lo esperado por demanda momentánea. Haz clic en "Reintentar Escaneo" o verifica el enfoque de la imagen.';
      } else if (isNetwork) {
        errorMsg =
          'No se pudo conectar con el servidor de escaneo. Por favor haz clic en "Reintentar Escaneo".';
      }

      setScanError(errorMsg);
    } finally {
      setIsScanning(false);
    }
  };

  const startScan = () => {
    if (!previewUrl) {
      setScanError(
        'Por favor selecciona o sube un documento (Imagen o PDF) o captura una foto con la cámara.'
      );
      return;
    }
    executeAiScan(previewUrl, fileMimeType);
  };

  const updateItemField = (id: string, field: keyof ScannedLineItem, val: any) => {
    setScannedItems((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;

        const updated = { ...item, [field]: val };

        if (field === 'cantidad' || field === 'valorUnitario') {
          const qty = Number(field === 'cantidad' ? val : updated.cantidad) || 0;
          const unit = Number(field === 'valorUnitario' ? val : updated.valorUnitario) || 0;
          updated.valorTotal = Math.round(qty * unit);
        } else if (field === 'valorTotal') {
          const totalVal = Number(val) || 0;
          updated.valorTotal = totalVal;
          const qty = Number(updated.cantidad) || 1;
          if (qty > 0) {
            updated.valorUnitario = Math.round(totalVal / qty);
          }
        }

        return updated;
      })
    );
  };

  const addEmptyRow = () => {
    const newItem: ScannedLineItem = {
      id: `scan-item-new-${Date.now()}`,
      producto: '',
      unidadMedida: 'unidad',
      cantidad: 1,
      quienRecibe: docHeader.quienRecibe || 'Arturo Gómez Echegoyen (Bodega Tránsito)',
      fechaVencimiento: '',
      valorUnitario: 0,
      porcentajeIva: 19,
      valorTotal: 0,
      observaciones: 'Agregado manualmente',
    };
    setScannedItems((prev) => [...prev, newItem]);
  };

  const removeRow = (id: string) => {
    setScannedItems((prev) => prev.filter((item) => item.id !== id));
  };

  const totalItemsCount = scannedItems.length;
  const totalCantidadSum = scannedItems.reduce((sum, item) => sum + (Number(item.cantidad) || 0), 0);
  const totalValorSum = scannedItems.reduce((sum, item) => sum + (Number(item.valorTotal) || 0), 0);

  let totalBrutoFinal = 0;
  let subtotalNetoCalculado = 0;
  let totalIvaCalculado = 0;

  if (taxMode === 'CON_IVA_INCLUIDO') {
    totalBrutoFinal = totalValorSum;
    if (
      docHeader.montoNetoDocumento &&
      docHeader.montoTotalDocumento &&
      Math.abs(totalValorSum - docHeader.montoTotalDocumento) < 100
    ) {
      subtotalNetoCalculado = docHeader.montoNetoDocumento;
    } else {
      subtotalNetoCalculado = Math.round(totalValorSum / 1.19);
    }
    totalIvaCalculado = totalBrutoFinal - subtotalNetoCalculado;
  } else {
    subtotalNetoCalculado = totalValorSum;
    if (
      docHeader.montoTotalDocumento &&
      docHeader.montoNetoDocumento &&
      Math.abs(totalValorSum - docHeader.montoNetoDocumento) < 100
    ) {
      totalBrutoFinal = docHeader.montoTotalDocumento;
    } else {
      totalBrutoFinal = Math.round(totalValorSum * 1.19);
    }
    totalIvaCalculado = totalBrutoFinal - subtotalNetoCalculado;
  }

  const handleCommitToInventory = () => {
    if (scannedItems.length === 0) {
      setScanError('No hay productos en la lista para guardar.');
      return;
    }

    const itemsToSave: Omit<InventoryItem, 'id'>[] = scannedItems.map((item) => ({
      fecha: docHeader.fecha,
      tipoDocumento: docHeader.tipoDocumento,
      numeroDocumento:
        docHeader.numeroDocumento ||
        (docHeader.tipoDocumento === 'ORDEN_COMPRA'
          ? docHeader.numeroOrdenCompra || 'OC-SIN-FOLIO'
          : 'S/N'),
      numeroOrdenCompra:
        docHeader.numeroOrdenCompra ||
        (docHeader.tipoDocumento === 'ORDEN_COMPRA' ? docHeader.numeroDocumento : undefined),
      proveedor: docHeader.proveedor || 'Proveedor Desconocido',
      producto: item.producto || 'Producto sin nombre',
      unidadMedida: item.unidadMedida || 'unidad',
      cantidad: Number(item.cantidad) || 0,
      quienRecibe:
        item.quienRecibe || docHeader.quienRecibe || 'Arturo Gómez Echegoyen (Bodega Tránsito)',
      fechaVencimiento: item.fechaVencimiento || '',
      valorUnitario: Number(item.valorUnitario) || 0,
      porcentajeIva: Number(item.porcentajeIva) || 0,
      valorTotal: Number(item.valorTotal) || 0,
      observaciones:
        item.observaciones ||
        (docHeader.numeroOrdenCompra
          ? `Recepción vinculada a ${docHeader.numeroOrdenCompra}`
          : ''),
      creadoEn: new Date().toISOString(),
    }));

    onSaveItems(itemsToSave);

    if (docHeader.tipoDocumento === 'ORDEN_COMPRA' && onNavigateToOrders) {
      onNavigateToOrders();
    } else {
      onNavigateToTable();
    }
  };

  const inputBase =
    'w-full bg-white dark:bg-[#161617] border border-black/[0.1] dark:border-white/[0.12] rounded-xl px-2.5 py-2 text-xs text-[#1D1D1F] dark:text-[#F5F5F7] placeholder:text-[#86868B] focus:border-[#0071E3] dark:focus:border-[#2997FF] focus:outline-none focus:ring-2 focus:ring-[#0071E3]/20 dark:focus:ring-[#2997FF]/25 transition-all';

  return (
    <div className="space-y-6">
      {/* High-Contrast Apple Hero */}
      <div className="bg-[#000000] dark:bg-[#161617] dark:border dark:border-white/[0.12] text-white rounded-3xl p-7 sm:p-8">
        <p className="text-xs font-medium text-white/60 dark:text-[#A1A1A6] mb-1.5">
          Lectura OCR Inteligente · Hospital Alto Hospicio
        </p>
        <h2 className="text-2xl sm:text-[32px] font-bold tracking-[-0.03em] text-white leading-tight">
          Escaneo y Extracción de Documentos
        </h2>
        <p className="text-white/70 dark:text-[#A1A1A6] text-sm mt-2 max-w-3xl leading-relaxed">
          Carga Facturas Electrónicas (DTE), Guías de Despacho u Órdenes de Compra en PDF o fotografía. El sistema reconoce automáticamente productos, cantidades y montos en segundos para tu verificación.
        </p>
      </div>

      {/* Input Method Selector */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <button
          type="button"
          onClick={() => handleModeChange('DOCUMENT')}
          className={`p-5 rounded-2xl border flex items-center gap-4 text-left cursor-pointer transition-all bg-white dark:bg-[#161617] ${
            scanMode === 'DOCUMENT'
              ? 'border-[#1D1D1F] dark:border-[#F5F5F7] ring-1 ring-[#1D1D1F] dark:ring-[#F5F5F7]'
              : 'border-black/[0.08] dark:border-white/[0.10] hover:border-black/20 dark:hover:border-white/25'
          }`}
        >
          <div
            className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 transition-colors ${
              scanMode === 'DOCUMENT'
                ? 'bg-[#1D1D1F] dark:bg-[#F5F5F7] text-white dark:text-[#1D1D1F]'
                : 'bg-[#F5F5F7] dark:bg-[#242426] text-[#1D1D1F] dark:text-[#F5F5F7]'
            }`}
          >
            <FileUp className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#6E6E73] dark:text-[#A1A1A6]">Método 1</span>
              {scanMode === 'DOCUMENT' && (
                <span className="text-xs font-medium text-[#0071E3] dark:text-[#2997FF] inline-flex items-center gap-1">
                  <Check className="w-3.5 h-3.5" /> Activo
                </span>
              )}
            </div>
            <h3 className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] text-base tracking-[-0.015em] mt-0.5">
              Cargar Documento (PDF o Imagen)
            </h3>
            <p className="text-xs text-[#6E6E73] dark:text-[#A1A1A6] mt-0.5">
              Facturas PDF, DTEs oficiales o imágenes JPG, PNG y WEBP
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => handleModeChange('CAMERA')}
          className={`p-5 rounded-2xl border flex items-center gap-4 text-left cursor-pointer transition-all bg-white dark:bg-[#161617] ${
            scanMode === 'CAMERA'
              ? 'border-[#1D1D1F] dark:border-[#F5F5F7] ring-1 ring-[#1D1D1F] dark:ring-[#F5F5F7]'
              : 'border-black/[0.08] dark:border-white/[0.10] hover:border-black/20 dark:hover:border-white/25'
          }`}
        >
          <div
            className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 transition-colors ${
              scanMode === 'CAMERA'
                ? 'bg-[#1D1D1F] dark:bg-[#F5F5F7] text-white dark:text-[#1D1D1F]'
                : 'bg-[#F5F5F7] dark:bg-[#242426] text-[#1D1D1F] dark:text-[#F5F5F7]'
            }`}
          >
            <Camera className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#6E6E73] dark:text-[#A1A1A6]">Método 2</span>
              {scanMode === 'CAMERA' && (
                <span className="text-xs font-medium text-[#0071E3] dark:text-[#2997FF] inline-flex items-center gap-1">
                  <Check className="w-3.5 h-3.5" /> Activo
                </span>
              )}
            </div>
            <h3 className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] text-base tracking-[-0.015em] mt-0.5">
              Escanear con Cámara en Vivo
            </h3>
            <p className="text-xs text-[#6E6E73] dark:text-[#A1A1A6] mt-0.5">
              Captura directa con cámara web o cámara del celular / tablet
            </p>
          </div>
        </button>
      </div>

      {/* Main Two-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Input Controls */}
        <div className="lg:col-span-5 bg-white dark:bg-[#161617] rounded-3xl p-6 border border-black/[0.08] dark:border-white/[0.10] space-y-5">
          {/* Document Type Segmented Control */}
          <div>
            <label className="block text-xs font-medium text-[#6E6E73] dark:text-[#A1A1A6] mb-2">
              Tipo de documento a procesar
            </label>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-full bg-[#F5F5F7] dark:bg-[#242426] border border-black/[0.06] dark:border-white/[0.08]">
              {(['FACTURA', 'GUIA', 'ORDEN_COMPRA'] as DocumentType[]).map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => {
                    setDocumentType(type);
                    setDocHeader((prev) => ({ ...prev, tipoDocumento: type }));
                  }}
                  className={`py-2 px-2.5 text-xs font-medium rounded-full transition-all text-center cursor-pointer ${
                    documentType === type
                      ? 'bg-white dark:bg-[#3A3A3C] text-[#1D1D1F] dark:text-[#F5F5F7] shadow-xs'
                      : 'text-[#6E6E73] dark:text-[#A1A1A6] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7]'
                  }`}
                >
                  {type === 'GUIA' ? 'Guía' : type === 'ORDEN_COMPRA' ? 'Orden OC' : 'Factura'}
                </button>
              ))}
            </div>
          </div>

          {/* 1. Document Upload Dropzone */}
          {scanMode === 'DOCUMENT' && (
            <div>
              <label className="block text-xs font-medium text-[#6E6E73] dark:text-[#A1A1A6] mb-2">
                Archivo del documento (PDF, JPG, PNG, WEBP)
              </label>
              <div
                onDragOver={handleDragOver}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className={`border border-dashed rounded-2xl p-6 text-center cursor-pointer transition-all ${
                  previewUrl
                    ? 'border-[#0071E3] dark:border-[#2997FF] bg-[#0071E3]/[0.03] dark:bg-[#2997FF]/[0.08]'
                    : 'border-black/20 dark:border-white/20 hover:border-[#0071E3] dark:hover:border-[#2997FF] bg-[#F5F5F7]/60 dark:bg-[#1D1D1F]/80 hover:bg-[#F5F5F7] dark:hover:bg-[#242426]'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/pdf,.pdf,image/jpeg,image/png,image/webp,image/jpg"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files && e.target.files[0]) {
                      handleFileSelect(e.target.files[0]);
                    }
                  }}
                />

                {pdfFileName ? (
                  <div className="space-y-3 py-3">
                    <div className="w-14 h-14 bg-[#1D1D1F] dark:bg-[#F5F5F7] text-white dark:text-[#1D1D1F] rounded-2xl flex items-center justify-center mx-auto">
                      <FileText className="w-7 h-7" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] truncate max-w-xs mx-auto">
                        {pdfFileName}
                      </p>
                      <p className="text-xs text-[#6E6E73] dark:text-[#A1A1A6] mt-0.5 tabular-nums">
                        PDF ({pdfFileSize}) · Listo para extracción
                      </p>
                    </div>
                    <span className="text-xs text-[#0071E3] dark:text-[#2997FF] font-medium hover:underline">
                      Cambiar archivo
                    </span>
                  </div>
                ) : previewUrl ? (
                  <div className="space-y-3">
                    <div className="max-h-64 overflow-hidden rounded-xl border border-black/[0.08] dark:border-white/[0.12] flex items-center justify-center bg-[#1D1D1F] dark:bg-[#000000]">
                      <img
                        src={previewUrl}
                        alt="Vista previa del documento"
                        className="max-h-64 object-contain"
                      />
                    </div>
                    <div className="flex items-center justify-between text-xs text-[#6E6E73] dark:text-[#A1A1A6] px-1">
                      <span className="font-medium truncate max-w-[200px]">
                        {selectedFile?.name || 'Imagen cargada'}
                      </span>
                      <span className="text-[#0071E3] dark:text-[#2997FF] font-medium hover:underline">
                        Cambiar imagen
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3 py-8">
                    <div className="w-12 h-12 bg-white dark:bg-[#242426] text-[#1D1D1F] dark:text-[#F5F5F7] rounded-2xl flex items-center justify-center mx-auto border border-black/[0.08] dark:border-white/[0.10]">
                      <Upload className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                        Haz clic o arrastra tu archivo aquí
                      </p>
                      <p className="text-xs text-[#6E6E73] dark:text-[#A1A1A6] mt-1 max-w-xs mx-auto">
                        Compatible con documentos digitales PDF y fotografías JPG, PNG o WEBP
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 2. Camera Scanner */}
          {scanMode === 'CAMERA' && (
            <div className="space-y-4">
              <div className="bg-[#F5F5F7] dark:bg-[#242426] p-4 rounded-2xl space-y-2.5">
                <div className="flex items-center gap-2 text-[#1D1D1F] dark:text-[#F5F5F7] font-medium text-xs">
                  <Smartphone className="w-4 h-4 text-[#0071E3] dark:text-[#2997FF]" />
                  <span>Captura rápida desde smartphone o tablet</span>
                </div>
                <input
                  ref={nativeCameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={handleNativeCameraCapture}
                />
                <button
                  type="button"
                  onClick={() => nativeCameraInputRef.current?.click()}
                  className="w-full bg-[#1D1D1F] dark:bg-[#F5F5F7] hover:bg-black dark:hover:bg-white text-white dark:text-[#1D1D1F] text-xs font-medium py-2.5 px-4 rounded-full transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  <span>Abrir Cámara del Dispositivo</span>
                </button>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-medium text-[#6E6E73] dark:text-[#A1A1A6]">
                    Visor de cámara en vivo
                  </label>
                  {isCameraActive && (
                    <button
                      type="button"
                      onClick={toggleCameraFacing}
                      className="text-xs font-medium text-[#0071E3] dark:text-[#2997FF] hover:text-[#0077ED] flex items-center gap-1 cursor-pointer"
                    >
                      <SwitchCamera className="w-3.5 h-3.5" />
                      <span>{cameraFacingMode === 'environment' ? 'Trasera' : 'Frontal'}</span>
                    </button>
                  )}
                </div>

                {capturedPhotoUrl ? (
                  <div className="space-y-3">
                    <div className="relative rounded-2xl overflow-hidden border border-black/[0.12] dark:border-white/[0.12] bg-[#000000] max-h-64 flex items-center justify-center">
                      <img
                        src={capturedPhotoUrl}
                        alt="Foto capturada con la cámara"
                        className="max-h-64 object-contain"
                      />
                      <div className="absolute top-2.5 right-2.5 bg-[#1D1D1F]/85 backdrop-blur-md text-white text-[11px] font-medium px-2.5 py-1 rounded-full flex items-center gap-1">
                        <Check className="w-3 h-3 text-[#30D158]" /> Capturada
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setCapturedPhotoUrl(null);
                          setPreviewUrl(null);
                          startCamera(cameraFacingMode);
                        }}
                        className="text-xs text-[#1D1D1F] dark:text-[#F5F5F7] font-medium flex items-center gap-1.5 px-3.5 py-2 bg-[#F5F5F7] dark:bg-[#242426] hover:bg-[#E8E8ED] dark:hover:bg-[#2C2C2E] rounded-full transition-colors cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" /> Retomar foto
                      </button>
                      <span className="text-xs text-[#6E6E73] dark:text-[#A1A1A6]">Lista para analizar</span>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="relative rounded-2xl overflow-hidden bg-[#1D1D1F] dark:bg-[#000000] border border-transparent dark:border-white/[0.10] aspect-[4/3] flex items-center justify-center">
                      {isCameraActive ? (
                        <>
                          <video
                            ref={videoRef}
                            autoPlay
                            playsInline
                            muted
                            className="w-full h-full object-cover"
                          />
                          <div className="absolute inset-4 border border-white/50 border-dashed rounded-xl pointer-events-none flex flex-col justify-between p-2">
                            <div className="text-[10px] text-white bg-black/55 backdrop-blur-sm px-2.5 py-1 rounded-full self-center">
                              Encuadra el documento
                            </div>
                            <div className="text-[10px] text-white/85 bg-black/55 backdrop-blur-sm px-2.5 py-1 rounded-full self-center">
                              Mantén buena iluminación
                            </div>
                          </div>
                        </>
                      ) : (
                        <div className="text-center p-6 text-white/70 space-y-3">
                          <CameraOff className="w-9 h-9 mx-auto stroke-[1.25]" />
                          <p className="text-xs">
                            {isCameraLoading ? 'Iniciando cámara...' : 'Cámara en vivo desactivada'}
                          </p>
                          <button
                            type="button"
                            disabled={isCameraLoading}
                            onClick={() => startCamera(cameraFacingMode)}
                            className="bg-[#0071E3] hover:bg-[#0077ED] text-white font-medium text-xs px-4 py-2 rounded-full transition-colors cursor-pointer inline-flex items-center gap-1.5"
                          >
                            <Camera className="w-3.5 h-3.5" />
                            <span>{isCameraLoading ? 'Cargando...' : 'Activar Cámara'}</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {isCameraActive && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={capturePhoto}
                          className="flex-1 bg-[#0071E3] hover:bg-[#0077ED] text-white font-medium text-xs py-3 px-4 rounded-full transition-colors cursor-pointer flex items-center justify-center gap-2"
                        >
                          <Camera className="w-4 h-4" />
                          <span>Tomar Foto del Documento</span>
                        </button>
                        <button
                          type="button"
                          onClick={stopCamera}
                          className="p-3 bg-[#F5F5F7] dark:bg-[#242426] hover:bg-[#E8E8ED] dark:hover:bg-[#2C2C2E] text-[#1D1D1F] dark:text-[#F5F5F7] rounded-full transition-colors cursor-pointer"
                          title="Apagar cámara"
                        >
                          <CameraOff className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {cameraError && (
                  <div className="p-3.5 bg-[#FFFBEB] dark:bg-[#FF9F0A]/15 border border-[#FDE68A] dark:border-[#FF9F0A]/30 rounded-2xl text-[#92400E] dark:text-[#FFD60A] text-xs flex items-start gap-2.5">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#B45309] dark:text-[#FF9F0A]" />
                    <div className="space-y-1">
                      <p className="font-medium">{cameraError}</p>
                      <button
                        type="button"
                        onClick={() => nativeCameraInputRef.current?.click()}
                        className="text-xs text-[#0071E3] dark:text-[#2997FF] font-medium hover:underline cursor-pointer"
                      >
                        Usar cámara nativa del dispositivo
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Primary AI Scan CTA */}
          <button
            type="button"
            disabled={isScanning || !previewUrl}
            onClick={startScan}
            className={`w-full py-3.5 px-5 rounded-full font-medium text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer ${
              isScanning || !previewUrl
                ? 'bg-[#F5F5F7] dark:bg-[#242426] text-[#86868B] cursor-not-allowed'
                : 'bg-[#0071E3] hover:bg-[#0077ED] text-white'
            }`}
          >
            {isScanning ? (
              <>
                <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                <span>Analizando documento con IA...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>Interpretar y Extraer Datos</span>
              </>
            )}
          </button>

          {scanError && (
            <div className="p-4 bg-[#FEF2F2] dark:bg-[#FF453A]/15 border border-[#FECACA] dark:border-[#FF453A]/30 rounded-2xl space-y-3 text-xs text-[#991B1B] dark:text-[#FF6961]">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#D70015] dark:text-[#FF453A]" />
                <div className="flex-1 leading-relaxed font-medium">{scanError}</div>
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={startScan}
                  disabled={isScanning || !previewUrl}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#D70015] hover:bg-[#B80012] text-white font-medium text-xs rounded-full transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reintentar Escaneo</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Editable Extracted Results */}
        <div className="lg:col-span-7 bg-white dark:bg-[#161617] rounded-3xl p-6 border border-black/[0.08] dark:border-white/[0.10] flex flex-col justify-between space-y-6">
          <div>
            <div className="flex items-center justify-between pb-4 border-b border-black/[0.08] dark:border-white/[0.10]">
              <div className="flex items-center gap-2">
                <FileCheck className="w-4 h-4 text-[#0071E3] dark:text-[#2997FF]" />
                <h3 className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] text-base tracking-[-0.02em]">
                  Registro Extraído (Editable)
                </h3>
              </div>
              {scanSuccess && (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#16A34A] dark:text-[#30D158]">
                  <CheckCircle2 className="w-4 h-4" /> Lectura completada
                </span>
              )}
            </div>

            {scannedItems.length === 0 ? (
              <div className="py-20 text-center text-[#6E6E73] dark:text-[#A1A1A6] space-y-3">
                <FileText className="w-11 h-11 mx-auto stroke-[1.25] text-[#86868B]" />
                <p className="text-sm font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                  Sin lectura activa todavía
                </p>
                <p className="text-xs text-[#6E6E73] dark:text-[#86868B] max-w-md mx-auto leading-relaxed">
                  Sube un archivo PDF o fotografía y presiona &quot;Interpretar y Extraer Datos&quot; para poblar automáticamente las columnas oficiales.
                </p>
              </div>
            ) : (
              <div className="space-y-5 mt-5">
                {/* Editable Document Header */}
                <div className="bg-[#F5F5F7] dark:bg-[#242426] p-4 rounded-2xl space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] flex items-center gap-1.5">
                      <Sliders className="w-3.5 h-3.5 text-[#0071E3] dark:text-[#2997FF]" /> Cabecera del Documento
                    </p>
                    <span className="text-[11px] text-[#6E6E73] dark:text-[#A1A1A6]">Verifica los campos</span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-[#6E6E73] dark:text-[#A1A1A6] mb-1">
                        Tipo Documento
                      </label>
                      <select
                        value={docHeader.tipoDocumento}
                        onChange={(e) => {
                          const newType = e.target.value as DocumentType;
                          setDocHeader((prev) => ({
                            ...prev,
                            tipoDocumento: newType,
                            numeroOrdenCompra:
                              newType === 'ORDEN_COMPRA'
                                ? prev.numeroDocumento || prev.numeroOrdenCompra
                                : prev.numeroOrdenCompra,
                          }));
                        }}
                        className={`${inputBase} font-medium cursor-pointer`}
                      >
                        <option value="FACTURA">Factura</option>
                        <option value="GUIA">Guía de Despacho</option>
                        <option value="ORDEN_COMPRA">Orden de Compra</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-[#6E6E73] dark:text-[#A1A1A6] mb-1">
                        N° / Folio
                      </label>
                      <input
                        type="text"
                        value={docHeader.numeroDocumento}
                        onChange={(e) => {
                          const val = e.target.value;
                          setDocHeader((prev) => ({
                            ...prev,
                            numeroDocumento: val,
                            numeroOrdenCompra:
                              prev.tipoDocumento === 'ORDEN_COMPRA' ? val : prev.numeroOrdenCompra,
                          }));
                        }}
                        placeholder="FAC-10452"
                        className={`${inputBase} font-mono font-medium`}
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-[#6E6E73] dark:text-[#A1A1A6] mb-1">
                        {docHeader.tipoDocumento === 'ORDEN_COMPRA'
                          ? 'N° Orden Compra'
                          : 'N° OC Vinculada'}
                      </label>
                      <input
                        type="text"
                        list="existing-ocs-list"
                        value={docHeader.numeroOrdenCompra}
                        onChange={(e) =>
                          setDocHeader({ ...docHeader, numeroOrdenCompra: e.target.value })
                        }
                        placeholder="OC-2026-001"
                        className={`${inputBase} font-mono font-semibold text-[#0071E3] dark:text-[#2997FF]`}
                      />
                      <datalist id="existing-ocs-list">
                        {uniqueExistingOCs.map((oc, idx) => (
                          <option key={idx} value={oc}>
                            {oc}
                          </option>
                        ))}
                      </datalist>
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-[#6E6E73] dark:text-[#A1A1A6] mb-1">
                        Fecha
                      </label>
                      <input
                        type="date"
                        value={docHeader.fecha}
                        onChange={(e) => setDocHeader({ ...docHeader, fecha: e.target.value })}
                        className={`${inputBase} font-mono`}
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-[#6E6E73] dark:text-[#A1A1A6] mb-1">
                        Proveedor
                      </label>
                      <input
                        type="text"
                        value={docHeader.proveedor}
                        onChange={(e) => setDocHeader({ ...docHeader, proveedor: e.target.value })}
                        placeholder="Ej: Vix Spa"
                        className={inputBase}
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-[#6E6E73] dark:text-[#A1A1A6] mb-1">
                        Quién Recibe
                      </label>
                      <input
                        type="text"
                        value={docHeader.quienRecibe}
                        onChange={(e) =>
                          setDocHeader({ ...docHeader, quienRecibe: e.target.value })
                        }
                        className={inputBase}
                      />
                    </div>
                  </div>
                </div>

                {/* Line Items Table */}
                <div>
                  <div className="flex items-center justify-between mb-2.5">
                    <p className="text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] flex items-center gap-1.5">
                      <Hash className="w-3.5 h-3.5 text-[#0071E3] dark:text-[#2997FF]" />
                      <span>Detalle de Alimentos ({scannedItems.length} filas)</span>
                    </p>
                    <button
                      type="button"
                      onClick={addEmptyRow}
                      className="text-xs text-[#0071E3] dark:text-[#2997FF] hover:text-[#0077ED] font-medium flex items-center gap-1 px-3 py-1 rounded-full bg-[#0071E3]/[0.08] dark:bg-[#2997FF]/15 hover:bg-[#0071E3]/[0.14] dark:hover:bg-[#2997FF]/25 transition-colors cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Agregar fila
                    </button>
                  </div>

                  <div className="overflow-x-auto border border-black/[0.08] dark:border-white/[0.10] rounded-2xl">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#F5F5F7] dark:bg-[#1D1D1F] text-[#6E6E73] dark:text-[#A1A1A6] font-semibold text-[10.5px] uppercase tracking-wider border-b border-black/[0.08] dark:border-white/[0.10]">
                        <tr>
                          <th className="p-2.5 min-w-[200px]">Producto / Alimento</th>
                          <th className="p-2.5 min-w-[115px]">Unidad</th>
                          <th className="p-2.5 min-w-[95px] text-right text-[#0071E3] dark:text-[#2997FF]">Cantidad</th>
                          <th className="p-2.5 min-w-[120px]">Vencimiento</th>
                          <th className="p-2.5 w-28 text-right">Unitario ($)</th>
                          <th className="p-2.5 w-20 text-center">IVA</th>
                          <th className="p-2.5 w-32 text-right">Total ($)</th>
                          <th className="p-2.5 min-w-[160px]">Observaciones</th>
                          <th className="p-2.5 w-10 text-center"></th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.08] bg-white dark:bg-[#161617]">
                        {scannedItems.map((item) => (
                          <tr key={item.id} className="hover:bg-[#F5F5F7]/50 dark:hover:bg-white/[0.04] transition-colors">
                            <td className="p-2">
                              <input
                                type="text"
                                list="scanner-catalog-suggestions"
                                value={item.producto}
                                onChange={(e) =>
                                  updateItemField(item.id, 'producto', e.target.value)
                                }
                                className="w-full px-2 py-1.5 bg-[#F5F5F7] dark:bg-[#242426] border border-transparent rounded-lg text-xs font-medium text-[#1D1D1F] dark:text-[#F5F5F7] focus:bg-white dark:focus:bg-[#1C1C1E] focus:border-[#0071E3] dark:focus:border-[#2997FF] focus:outline-none"
                                placeholder="Nombre del alimento..."
                              />
                            </td>
                            <td className="p-2">
                              <input
                                type="text"
                                value={item.unidadMedida}
                                onChange={(e) =>
                                  updateItemField(item.id, 'unidadMedida', e.target.value)
                                }
                                className="w-full px-2 py-1.5 bg-[#F5F5F7] dark:bg-[#242426] border border-transparent rounded-lg text-xs text-[#1D1D1F] dark:text-[#F5F5F7] focus:bg-white dark:focus:bg-[#1C1C1E] focus:border-[#0071E3] dark:focus:border-[#2997FF] focus:outline-none"
                                placeholder="kg, un..."
                              />
                            </td>
                            <td className="p-2">
                              <input
                                type="number"
                                step="any"
                                min="0"
                                value={item.cantidad}
                                onChange={(e) =>
                                  updateItemField(item.id, 'cantidad', e.target.value)
                                }
                                className="w-full px-2 py-1.5 bg-[#0071E3]/[0.06] dark:bg-[#2997FF]/15 border border-[#0071E3]/25 dark:border-[#2997FF]/35 rounded-lg text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] text-right tabular-nums focus:bg-white dark:focus:bg-[#1C1C1E] focus:border-[#0071E3] dark:focus:border-[#2997FF] focus:outline-none"
                              />
                            </td>
                            <td className="p-2">
                              <input
                                type="date"
                                value={item.fechaVencimiento}
                                onChange={(e) =>
                                  updateItemField(item.id, 'fechaVencimiento', e.target.value)
                                }
                                className="w-full px-2 py-1.5 bg-[#F5F5F7] dark:bg-[#242426] border border-transparent rounded-lg text-xs font-mono text-[#1D1D1F] dark:text-[#F5F5F7] focus:bg-white dark:focus:bg-[#1C1C1E] focus:border-[#0071E3] dark:focus:border-[#2997FF] focus:outline-none"
                              />
                            </td>
                            <td className="p-2">
                              <input
                                type="number"
                                value={item.valorUnitario}
                                onChange={(e) =>
                                  updateItemField(item.id, 'valorUnitario', e.target.value)
                                }
                                className="w-full px-2 py-1.5 bg-[#F5F5F7] dark:bg-[#242426] border border-transparent rounded-lg text-xs text-right tabular-nums text-[#1D1D1F] dark:text-[#F5F5F7] focus:bg-white dark:focus:bg-[#1C1C1E] focus:border-[#0071E3] dark:focus:border-[#2997FF] focus:outline-none"
                              />
                            </td>
                            <td className="p-2">
                              <select
                                value={item.porcentajeIva}
                                onChange={(e) =>
                                  updateItemField(item.id, 'porcentajeIva', Number(e.target.value))
                                }
                                className="w-full px-1.5 py-1.5 bg-[#F5F5F7] dark:bg-[#242426] border border-transparent rounded-lg text-xs text-center tabular-nums text-[#1D1D1F] dark:text-[#F5F5F7] focus:bg-white dark:focus:bg-[#1C1C1E] focus:border-[#0071E3] dark:focus:border-[#2997FF] focus:outline-none"
                              >
                                <option value={19}>19%</option>
                                <option value={0}>0%</option>
                              </select>
                            </td>
                            <td className="p-2">
                              <input
                                type="number"
                                min="0"
                                value={item.valorTotal}
                                onChange={(e) =>
                                  updateItemField(item.id, 'valorTotal', e.target.value)
                                }
                                className="w-full px-2 py-1.5 bg-[#F5F5F7] dark:bg-[#242426] border border-transparent rounded-lg text-xs font-semibold text-[#0071E3] dark:text-[#2997FF] text-right tabular-nums focus:bg-white dark:focus:bg-[#1C1C1E] focus:border-[#0071E3] dark:focus:border-[#2997FF] focus:outline-none"
                              />
                            </td>
                            <td className="p-2">
                              <input
                                type="text"
                                value={item.observaciones}
                                onChange={(e) =>
                                  updateItemField(item.id, 'observaciones', e.target.value)
                                }
                                className="w-full px-2 py-1.5 bg-[#F5F5F7] dark:bg-[#242426] border border-transparent rounded-lg text-xs text-[#6E6E73] dark:text-[#A1A1A6] focus:bg-white dark:focus:bg-[#1C1C1E] focus:border-[#0071E3] dark:focus:border-[#2997FF] focus:outline-none"
                                placeholder="Notas..."
                              />
                            </td>
                            <td className="p-2 text-center">
                              <button
                                type="button"
                                onClick={() => removeRow(item.id)}
                                className="text-[#86868B] hover:text-[#D70015] dark:hover:text-[#FF453A] p-1 transition-colors cursor-pointer"
                                title="Eliminar fila"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <datalist id="scanner-catalog-suggestions">
                    {MASTER_CATALOG.map((catItem) => (
                      <option key={catItem.id} value={catItem.producto}>
                        {catItem.categoria} - {catItem.formatoSolicitado}
                      </option>
                    ))}
                  </datalist>
                </div>
              </div>
            )}
          </div>

          {/* Bottom IVA Treatment, Totals & Commit */}
          {scannedItems.length > 0 && (
            <div className="pt-5 border-t border-black/[0.08] dark:border-white/[0.10] space-y-4">
              {/* IVA Mode Segmented Bar */}
              <div className="bg-[#F5F5F7] dark:bg-[#242426] p-4 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
                <div className="flex items-start gap-2.5">
                  <Calculator className="w-4 h-4 text-[#0071E3] dark:text-[#2997FF] mt-0.5 shrink-0" />
                  <div>
                    <span className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] block">
                      Tratamiento del IVA (19%)
                    </span>
                    <p className="text-[11px] text-[#6E6E73] dark:text-[#A1A1A6] mt-0.5">
                      {taxMode === 'CON_IVA_INCLUIDO'
                        ? 'Los montos ya incluyen IVA. No se adicionará impuesto extra.'
                        : 'Los precios de línea son netos. Se agrega 19% de IVA al total.'}
                    </p>
                  </div>
                </div>

                <div className="inline-flex items-center p-1 rounded-full bg-white dark:bg-[#161617] border border-black/[0.08] dark:border-white/[0.10] shrink-0 self-start md:self-auto">
                  <button
                    type="button"
                    onClick={() => setTaxMode('CON_IVA_INCLUIDO')}
                    className={`px-3 py-1.5 rounded-full font-medium text-xs transition-all cursor-pointer ${
                      taxMode === 'CON_IVA_INCLUIDO'
                        ? 'bg-[#1D1D1F] dark:bg-[#F5F5F7] text-white dark:text-[#1D1D1F]'
                        : 'text-[#6E6E73] dark:text-[#A1A1A6] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7]'
                    }`}
                  >
                    IVA incluido
                  </button>
                  <button
                    type="button"
                    onClick={() => setTaxMode('NETO_MAS_IVA')}
                    className={`px-3 py-1.5 rounded-full font-medium text-xs transition-all cursor-pointer ${
                      taxMode === 'NETO_MAS_IVA'
                        ? 'bg-[#0071E3] text-white'
                        : 'text-[#6E6E73] dark:text-[#A1A1A6] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7]'
                    }`}
                  >
                    Neto + 19% IVA
                  </button>
                </div>
              </div>

              {docHeader.tipoDocumento === 'FACTURA' && taxMode === 'NETO_MAS_IVA' && (
                <div className="bg-[#FFFBEB] dark:bg-[#FF9F0A]/15 border border-[#FDE68A] dark:border-[#FF9F0A]/30 rounded-2xl p-3.5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
                  <div className="flex items-start gap-2.5">
                    <AlertCircle className="w-4 h-4 text-[#B45309] dark:text-[#FF9F0A] shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold text-[#92400E] dark:text-[#FFD60A]">Verificación de IVA en Factura</p>
                      <p className="text-[#92400E]/80 dark:text-[#FFD60A]/80 text-[11px] mt-0.5 tabular-nums">
                        Si los valores ya incluyen IVA, sumar 19% elevaría el total de ${totalValorSum.toLocaleString('es-CL')} a ${Math.round(totalValorSum * 1.19).toLocaleString('es-CL')} CLP.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTaxMode('CON_IVA_INCLUIDO')}
                    className="bg-[#1D1D1F] dark:bg-[#F5F5F7] hover:bg-black dark:hover:bg-white text-white dark:text-[#1D1D1F] font-medium px-3.5 py-1.5 rounded-full text-xs shrink-0 cursor-pointer transition-colors"
                  >
                    Usar IVA incluido
                  </button>
                </div>
              )}

              {/* High-Contrast Totals Strip */}
              <div className="bg-[#1D1D1F] dark:bg-[#242426] dark:border dark:border-white/[0.12] text-white p-4 rounded-2xl flex flex-wrap items-center justify-between gap-4 text-xs">
                <div className="flex items-center gap-5 tabular-nums">
                  <div>
                    <span className="text-white/60 dark:text-[#A1A1A6] block text-[11px]">Ítems</span>
                    <strong className="text-white font-semibold text-sm">{totalItemsCount}</strong>
                  </div>
                  <div>
                    <span className="text-white/60 dark:text-[#A1A1A6] block text-[11px]">Unidades</span>
                    <strong className="text-white font-semibold text-sm">
                      {totalCantidadSum.toLocaleString('es-CL')}
                    </strong>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-5 tabular-nums">
                  <div>
                    <span className="text-white/60 dark:text-[#A1A1A6] block text-[11px]">Neto</span>
                    <strong className="text-white font-medium">
                      ${subtotalNetoCalculado.toLocaleString('es-CL')}
                    </strong>
                  </div>
                  <div>
                    <span className="text-white/60 dark:text-[#A1A1A6] block text-[11px]">IVA (19%)</span>
                    <strong className="text-white font-medium">
                      ${totalIvaCalculado.toLocaleString('es-CL')}
                    </strong>
                  </div>
                  <div className="text-right">
                    <span className="text-white/60 dark:text-[#A1A1A6] block text-[11px]">Total Documento</span>
                    <strong className="text-white font-bold text-base">
                      ${totalBrutoFinal.toLocaleString('es-CL')} CLP
                    </strong>
                  </div>
                </div>
              </div>

              {/* Commit Action */}
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pt-1">
                <div className="text-xs text-[#6E6E73] dark:text-[#A1A1A6]">
                  <p className="font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">
                    {docHeader.tipoDocumento === 'ORDEN_COMPRA'
                      ? `Destino: Hoja 2 · Órdenes de Compra (${scannedItems.length} ítems)`
                      : `Destino: Hoja 1 · Facturas y Guías (${scannedItems.length} ítems)${
                          docHeader.numeroOrdenCompra ? ` · Rebaja OC ${docHeader.numeroOrdenCompra}` : ''
                        }`}
                  </p>
                  <p className="text-[11px] text-[#86868B] mt-0.5">
                    Sincronización automática con Google Sheets
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCommitToInventory}
                  className={`w-full sm:w-auto font-medium text-xs px-6 py-3 rounded-full transition-colors flex items-center justify-center gap-2 cursor-pointer ${
                    docHeader.tipoDocumento === 'ORDEN_COMPRA'
                      ? 'bg-[#1D1D1F] dark:bg-[#F5F5F7] hover:bg-black dark:hover:bg-white text-white dark:text-[#1D1D1F]'
                      : 'bg-[#0071E3] hover:bg-[#0077ED] text-white'
                  }`}
                >
                  <Save className="w-4 h-4" />
                  <span>
                    {docHeader.tipoDocumento === 'ORDEN_COMPRA'
                      ? 'Guardar en Hoja 2 (OC)'
                      : 'Guardar Recepción en Hoja 1'}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
