import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Barcode, Camera, CameraOff, Loader2, PackagePlus, Search } from 'lucide-react';
import { CategoryType, Permission, type ProductRecord } from '@barber-pos/shared';
import { catalogApi } from '@/services/pos-api';
import { useAuthStore } from '@/stores/auth-store';
import { useCartStore } from '@/stores/cart-store';
import { toast } from '@/stores/toast-store';
import { parseRupeesToPaise } from '@/lib/utils';
import { BottomSheet } from '@/components/common/BottomSheet';
import { Button, Input, Label } from '@/components/common/ui';

interface BarcodeScannerSheetProps {
  open: boolean;
  initialCode?: string | null;
  onClose: () => void;
}

interface NativeBarcodeDetector {
  detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue: string }>>;
}

declare global {
  interface Window {
    BarcodeDetector?: new (options?: { formats?: string[] }) => NativeBarcodeDetector;
  }
}

export function BarcodeScannerSheet({ open, initialCode, onClose }: BarcodeScannerSheetProps) {
  const qc = useQueryClient();
  const hasAddProductPermission = useAuthStore((s) => s.hasPermission(Permission.ADD_PRODUCTS));
  const addProduct = useCartStore((s) => s.addProduct);

  const videoRef = useRef<HTMLVideoElement>(null);
  const cleanupRef = useRef<(() => void) | null>(null);
  const lastScannedRef = useRef<string>('');

  const [manualCode, setManualCode] = useState('');
  const [cameraStatus, setCameraStatus] = useState<'idle' | 'starting' | 'active' | 'error'>('idle');
  const [cameraError, setCameraError] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [notFoundCode, setNotFoundCode] = useState<string | null>(null);
  const [lookupError, setLookupError] = useState('');

  // Quick product registration state (shown ONLY when Permission.ADD_PRODUCTS is granted)
  const [regName, setRegName] = useState('');
  const [regSku, setRegSku] = useState('');
  const [regCategoryId, setRegCategoryId] = useState('');
  const [regCost, setRegCost] = useState('');
  const [regPrice, setRegPrice] = useState('');
  const [regStock, setRegStock] = useState('1');

  const { data: productCategories = [] } = useQuery({
    queryKey: ['categories', CategoryType.PRODUCT],
    queryFn: ({ signal }) => catalogApi.categories(CategoryType.PRODUCT, signal),
    enabled: open && hasAddProductPermission,
  });

  useEffect(() => {
    if (productCategories.length > 0 && !regCategoryId) {
      setRegCategoryId(productCategories[0].id);
    }
  }, [productCategories, regCategoryId]);

  const stopCamera = () => {
    if (cleanupRef.current) {
      cleanupRef.current();
      cleanupRef.current = null;
    }
    setCameraStatus('idle');
  };

  const handleLookup = async (code: string) => {
    const trimmed = code.trim();
    if (!trimmed || lookupLoading) return;
    setLookupLoading(true);
    setLookupError('');
    setNotFoundCode(null);

    try {
      const product: ProductRecord = await catalogApi.lookupBarcode(trimmed);
      const result = addProduct(product);
      if (result.added) {
        toast.success(`Added "${product.name}" to cart`);
        lastScannedRef.current = '';
        stopCamera();
        onClose();
      } else {
        setLookupError(result.reason ?? 'Product cannot be added right now.');
      }
    } catch (err) {
      const msg = (err as Error).message || 'Product not found';
      if (/not found/i.test(msg) || (err as { statusCode?: number }).statusCode === 404) {
        setNotFoundCode(trimmed);
        setRegSku(`SKU-${trimmed.slice(-6).toUpperCase()}`);
      } else {
        setLookupError(msg);
      }
    } finally {
      setLookupLoading(false);
    }
  };

  useEffect(() => {
    if (!open) {
      stopCamera();
      setNotFoundCode(null);
      setLookupError('');
      setCameraError('');
      setManualCode('');
      lastScannedRef.current = '';
      return;
    }
    if (initialCode) {
      setManualCode(initialCode);
      void handleLookup(initialCode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialCode]);

  const startCamera = async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraStatus('error');
      setCameraError('Camera scanning is unavailable in this browser. Use manual entry below.');
      return;
    }

    stopCamera();
    setCameraStatus('starting');
    setCameraError('');

    const onDetected = (value: string) => {
      const clean = value.trim();
      if (!clean || clean === lastScannedRef.current) return;
      lastScannedRef.current = clean;
      setManualCode(clean);
      void handleLookup(clean);
    };

    try {
      // Prefer native BarcodeDetector when available (Android Chrome)
      if (typeof window.BarcodeDetector === 'function') {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        const video = videoRef.current;
        if (!video) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        video.srcObject = stream;
        await video.play();
        setCameraStatus('active');

        const detector = new window.BarcodeDetector({
          formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'qr_code'],
        });
        let active = true;
        let timerId = 0;

        const scanFrame = async () => {
          if (!active || !videoRef.current) return;
          try {
            if (videoRef.current.readyState >= 2) {
              const codes = await detector.detect(videoRef.current);
              if (codes[0]?.rawValue) {
                onDetected(codes[0].rawValue);
              }
            }
          } catch {
            // Continue scanning next frame
          }
          if (active) {
            timerId = window.setTimeout(() => void scanFrame(), 250);
          }
        };
        void scanFrame();

        cleanupRef.current = () => {
          active = false;
          window.clearTimeout(timerId);
          stream.getTracks().forEach((t) => t.stop());
          if (videoRef.current) videoRef.current.srcObject = null;
        };
        return;
      }

      // Fallback: @zxing/browser
      const { BrowserMultiFormatReader } = await import('@zxing/browser');
      const reader = new BrowserMultiFormatReader();
      setCameraStatus('active');

      const controls = await reader.decodeFromConstraints(
        { video: { facingMode: { ideal: 'environment' } } },
        videoRef.current!,
        (result) => {
          if (result) {
            onDetected(result.getText());
          }
        },
      );

      cleanupRef.current = () => {
        controls.stop();
      };
    } catch (err) {
      setCameraStatus('error');
      const msg = (err as Error).message || '';
      if (/denied|permission/i.test(msg)) {
        setCameraError('Camera permission denied. Allow camera access or enter the barcode manually.');
      } else {
        setCameraError('Could not start camera scanner. Use manual barcode entry below.');
      }
    }
  };

  useEffect(() => () => stopCamera(), []);

  const registerMutation = useMutation({
    mutationFn: () =>
      catalogApi.createProduct({
        name: regName.trim(),
        sku: regSku.trim(),
        barcode: notFoundCode ?? undefined,
        categoryId: regCategoryId,
        purchasePricePaise: parseRupeesToPaise(regCost),
        sellingPricePaise: parseRupeesToPaise(regPrice),
        initialStock: Math.max(0, Math.floor(Number(regStock) || 0)),
      }),
    onSuccess: (created) => {
      void qc.invalidateQueries({ queryKey: ['products'] });
      const res = addProduct(created);
      if (res.added) {
        toast.success(`Registered & added "${created.name}"`);
      } else {
        toast.info(`Registered "${created.name}"`);
      }
      setNotFoundCode(null);
      setRegName('');
      setRegCost('');
      setRegPrice('');
      onClose();
    },
    onError: (err) => setLookupError((err as Error).message),
  });

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Barcode Scanner"
      subtitle="Scan with camera, USB/Bluetooth scanner, or enter manually"
    >
      <div className="space-y-4">
        {/* Camera Preview */}
        <div className="relative overflow-hidden rounded-2xl border border-line bg-charcoal">
          <video
            ref={videoRef}
            playsInline
            muted
            className={cameraStatus === 'active' ? 'h-52 w-full object-cover' : 'hidden'}
          />
          {cameraStatus !== 'active' && (
            <div className="flex h-44 flex-col items-center justify-center gap-2.5 px-4 text-center text-white">
              {cameraStatus === 'error' ? (
                <CameraOff className="h-8 w-8 text-copper" />
              ) : (
                <Camera className="h-8 w-8 text-copper" />
              )}
              <p className="max-w-xs text-xs text-neutral-300">
                {cameraError || 'Tap below to open your rear camera and scan a product barcode.'}
              </p>
              <Button
                variant="copper"
                size="sm"
                onClick={() => void startCamera()}
                disabled={cameraStatus === 'starting'}
              >
                {cameraStatus === 'starting' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {cameraStatus === 'starting' ? 'Opening Camera…' : 'Start Camera'}
              </Button>
            </div>
          )}
          {cameraStatus === 'active' && (
            <>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-8 top-1/2 h-0.5 -translate-y-1/2 bg-copper shadow-[0_0_12px_#B8734E]"
              />
              <button
                type="button"
                onClick={stopCamera}
                className="absolute right-2.5 top-2.5 rounded-lg bg-charcoal/80 px-2.5 py-1 text-[11px] font-semibold text-white"
              >
                Stop
              </button>
            </>
          )}
        </div>

        {/* Manual Barcode Lookup */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleLookup(manualCode);
          }}
          className="flex gap-2"
        >
          <div className="relative flex-1">
            <Barcode className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
            <Input
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder="Enter barcode number…"
              className="pl-9"
              autoComplete="off"
            />
          </div>
          <Button type="submit" disabled={!manualCode.trim() || lookupLoading}>
            {lookupLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            Find
          </Button>
        </form>

        {lookupError && (
          <div
            role="alert"
            className="rounded-xl border border-error/25 bg-error-soft px-3.5 py-2.5 text-xs font-medium text-error"
          >
            {lookupError}
          </div>
        )}

        {/* Clear Not-Found State */}
        {notFoundCode && (
          <div className="space-y-3 rounded-2xl border border-copper/30 bg-copper-soft/60 p-4">
            <div className="flex items-start gap-2.5">
              <PackagePlus className="mt-0.5 h-5 w-5 shrink-0 text-copper" />
              <div>
                <h3 className="text-sm font-semibold text-charcoal">
                  Product not found for barcode “{notFoundCode}”
                </h3>
                <p className="mt-0.5 text-xs text-neutral-600">
                  {hasAddProductPermission
                    ? 'You have permission to register this product below. It will be saved to inventory and added to the cart.'
                    : 'Please ask the shop owner to register this barcode before billing it.'}
                </p>
              </div>
            </div>

            {hasAddProductPermission && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setLookupError('');
                  if (!regName.trim() || !regSku.trim() || !regCategoryId || !regPrice) {
                    setLookupError('Name, SKU, category, and selling price are required.');
                    return;
                  }
                  registerMutation.mutate();
                }}
                className="space-y-2.5 pt-1"
              >
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="col-span-2">
                    <Label htmlFor="reg-prod-name" required>
                      Product Name
                    </Label>
                    <Input
                      id="reg-prod-name"
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                      placeholder="e.g. Matte Hair Wax"
                    />
                  </div>
                  <div>
                    <Label htmlFor="reg-prod-sku" required>
                      SKU
                    </Label>
                    <Input
                      id="reg-prod-sku"
                      value={regSku}
                      onChange={(e) => setRegSku(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label htmlFor="reg-prod-cat" required>
                      Category
                    </Label>
                    <select
                      id="reg-prod-cat"
                      value={regCategoryId}
                      onChange={(e) => setRegCategoryId(e.target.value)}
                      className="flex min-h-[44px] w-full rounded-xl border border-line bg-white px-3 text-sm text-charcoal focus-visible:border-copper focus-visible:outline-none"
                    >
                      {productCategories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <Label htmlFor="reg-prod-cost">Cost Price (₹)</Label>
                    <Input
                      id="reg-prod-cost"
                      type="number"
                      min="0"
                      step="0.01"
                      value={regCost}
                      onChange={(e) => setRegCost(e.target.value)}
                      placeholder="0.00"
                    />
                  </div>
                  <div>
                    <Label htmlFor="reg-prod-price" required>
                      Selling Price (₹)
                    </Label>
                    <Input
                      id="reg-prod-price"
                      type="number"
                      min="0"
                      step="0.01"
                      value={regPrice}
                      onChange={(e) => setRegPrice(e.target.value)}
                      placeholder="299.00"
                    />
                  </div>
                  <div className="col-span-2">
                    <Label htmlFor="reg-prod-stock">Opening Stock</Label>
                    <Input
                      id="reg-prod-stock"
                      type="number"
                      min="0"
                      step="1"
                      value={regStock}
                      onChange={(e) => setRegStock(e.target.value)}
                    />
                  </div>
                </div>
                <Button
                  type="submit"
                  variant="copper"
                  className="w-full"
                  disabled={registerMutation.isPending}
                >
                  {registerMutation.isPending ? 'Registering…' : 'Register & Add to Cart'}
                </Button>
              </form>
            )}
          </div>
        )}
      </div>
    </BottomSheet>
  );
}
