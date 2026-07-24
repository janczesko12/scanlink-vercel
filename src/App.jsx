import { useEffect, useMemo, useRef, useState } from 'react'
import {
  NavLink,
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom'
import {
  Barcode,
  Box,
  Camera,
  Clock3,
  Layers3,
  ListChecks,
  Plus,
  ScanBarcode,
  Search,
  Settings2,
  Sparkles,
  SquareMousePointer,
  Trash2,
  Warehouse,
  ClipboardCopy,
} from 'lucide-react'
import { motion } from 'framer-motion'
import {
  addDoc,
  collection,
  doc,
  getDoc,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
} from 'firebase/firestore'
import { Html5Qrcode } from 'html5-qrcode'

import './App.css'
import { db, firebaseConfig } from './firebase/firebase.js'

const PRODUCT_COLLECTION = 'products'
const SCAN_COLLECTION = 'scans'

const fmt = (value) => {
  if (value == null) return '—'
  if (typeof value === 'number') {
    return new Intl.DateTimeFormat('pl-PL', {
      dateStyle: 'short',
      timeStyle: 'medium',
    }).format(value)
  }
  return value
}

const now = () => Date.now()
const safeText = (value) => (value || '').toString().trim()

function App() {
  return (
    <Routes>
      <Route element={<Shell />}>
        <Route index element={<Navigate to="/scan" replace />} />
        <Route path="/scan" element={<ScannerPage />} />
        <Route path="/pc" element={<DashboardPage />} />
        <Route path="/products" element={<ProductsPage />} />
        <Route path="/history" element={<HistoryPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/scan" replace />} />
      </Route>
    </Routes>
  )
}

function Shell() {
  const location = useLocation()
  const [stats, setStats] = useState({ products: 0, scans: 0, missing: 0 })

  useEffect(() => {
    const unsubs = []

    unsubs.push(
      onSnapshot(collection(db, PRODUCT_COLLECTION), (snap) => {
        setStats((s) => ({ ...s, products: snap.size }))
      })
    )

    unsubs.push(
      onSnapshot(collection(db, SCAN_COLLECTION), (snap) => {
        let missing = 0
        snap.forEach((docSnap) => {
          if (docSnap.data()?.status === 'missing') missing += 1
        })
        setStats((s) => ({ ...s, scans: snap.size, missing }))
      })
    )

    return () => unsubs.forEach((fn) => fn && fn())
  }, [])

  const navItems = [
    { to: '/scan', label: 'Skaner', icon: Camera },
    { to: '/pc', label: 'Panel PC', icon: Warehouse },
    { to: '/products', label: 'Produkty', icon: Box },
    { to: '/history', label: 'Historia', icon: Clock3 },
    { to: '/settings', label: 'Ustawienia', icon: Settings2 },
  ]

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brandMark">
            <Barcode size={22} />
          </div>
          <div>
            <div className="brandTitle">ScanLink v2</div>
            <div className="brandSub">iPhone → Firestore → PC</div>
          </div>
        </div>

        <div className="statStrip">
          <div>
            <strong>{stats.products}</strong>
            <span>produkty</span>
          </div>
          <div>
            <strong>{stats.scans}</strong>
            <span>skany</span>
          </div>
          <div>
            <strong>{stats.missing}</strong>
            <span>nowe</span>
          </div>
        </div>

        <nav className="nav">
          {navItems.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) => `navLink ${isActive ? 'active' : ''}`}
            >
              <Icon size={18} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="sidebarCard">
          <div className="sidebarCardTop">
            <Sparkles size={18} />
            <span>Wersja 2.0</span>
          </div>
          <p>
            Skanuj kod na iPhonie i oglądaj wyniki na PC na żywo bez tuneli i bez Pythona.
          </p>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div>
            <div className="eyebrow">System magazynowy</div>
            <h1>ScanLink</h1>
          </div>
          <div className="topbarChip">
            <SquareMousePointer size={16} />
            <span>{location.pathname}</span>
          </div>
        </header>

        <div className="contentCard">
          <Outlet />
        </div>
      </main>
    </div>
  )
}

function SectionHeader({ title, subtitle, action }) {
  return (
    <div className="sectionHeader">
      <div>
        <h2>{title}</h2>
        {subtitle ? <p>{subtitle}</p> : null}
      </div>
      {action}
    </div>
  )
}

function StatCard({ icon: Icon, label, value, tone = 'blue' }) {
  return (
    <div className={`statCard tone-${tone}`}>
      <div className="statIcon"><Icon size={18} /></div>
      <div>
        <span>{label}</span>
        <strong>{value}</strong>
      </div>
    </div>
  )
}

function CameraPanel({ onScan }) {
  const [cameraOn, setCameraOn] = useState(false)
  const [cameraError, setCameraError] = useState('')
  const readerId = useMemo(() => `reader-${Math.random().toString(36).slice(2, 8)}`, [])
  const mountedRef = useRef(false)
  const scannerRef = useRef(null)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      if (scannerRef.current) {
        scannerRef.current.stop().catch(() => {})
        scannerRef.current.clear().catch(() => {})
        scannerRef.current = null
      }
    }
  }, [])

  const start = async () => {
    try {
      setCameraError('')
      setCameraOn(true)
      if (!mountedRef.current) return
      const inst = new Html5Qrcode(readerId)
      scannerRef.current = inst
      const devices = await Html5Qrcode.getCameras()
      const preferred =
        devices.find((d) => /back|rear|environment/i.test(d.label)) || devices[0]

      await inst.start(
        preferred?.id || { facingMode: 'environment' },
        {
          fps: 12,
          qrbox: { width: 260, height: 140 },
          aspectRatio: 1.3333,
        },
        async (decodedText) => {
          await onScan(decodedText)
        },
        () => {}
      )
    } catch (error) {
      console.error(error)
      setCameraOn(false)
      setCameraError('Nie udało się uruchomić kamery. Otwórz stronę na HTTPS i zezwól na aparat.')
    }
  }

  const stop = async () => {
    try {
      if (scannerRef.current) {
        await scannerRef.current.stop()
        await scannerRef.current.clear()
      }
    } catch {}
    scannerRef.current = null
    setCameraOn(false)
  }

  return (
    <div className="panelCard scannerCameraCard">
      <div className="cameraBox">
        <div id={readerId} className="reader" />
        {!cameraOn ? (
          <div className="cameraOverlay">
            <Camera size={22} />
            <strong>Gotowe do skanowania</strong>
            <span>Naciśnij start i skieruj aparat na kod kreskowy.</span>
          </div>
        ) : null}
      </div>
      <div className="cameraActions">
        <button className="primaryBtn" onClick={start}>Start kamery</button>
        <button className="secondaryBtn" onClick={stop}>Stop</button>
      </div>
      {cameraError ? <div className="notice danger">{cameraError}</div> : null}
    </div>
  )
}

function ScannerPage() {
  const navigate = useNavigate()
  const [status, setStatus] = useState('idle')
  const [code, setCode] = useState('')
  const [lastScan, setLastScan] = useState(null)
  const [product, setProduct] = useState(null)
  const [loading, setLoading] = useState(false)
  const [history, setHistory] = useState([])
  const [manualCode, setManualCode] = useState('')
  const [adjustQty, setAdjustQty] = useState(1)
  const [newProduct, setNewProduct] = useState({
    name: '',
    location: '',
    stock: 1,
  })

  useEffect(() => {
    const q = query(collection(db, SCAN_COLLECTION), orderBy('createdAt', 'desc'), limit(8))
    return onSnapshot(q, (snap) => {
      setHistory(snap.docs.map((d) => ({ id: d.id, ...d.data() })))
    })
  }, [])

  useEffect(() => {
    setNewProduct((prev) => ({
      ...prev,
      name: product?.name || prev.name,
      location: product?.location || prev.location,
      stock: Number.isFinite(product?.stock) ? product.stock : prev.stock,
    }))
  }, [product])

  const refreshProduct = async (lookupCode) => {
    const ref = doc(db, PRODUCT_COLLECTION, lookupCode)
    const snap = await getDoc(ref)
    return snap.exists() ? { id: snap.id, ...snap.data() } : null
  }

  const scanBarcode = async (rawCode, source = 'iphone-camera') => {
    const cleaned = safeText(rawCode)
    if (!cleaned || loading) return
    setLoading(true)
    setStatus('looking-up')
    setCode(cleaned)
    setLastScan({ code: cleaned, at: now(), source })

    const found = await refreshProduct(cleaned)
    setProduct(found)

    await addDoc(collection(db, SCAN_COLLECTION), {
      code: cleaned,
      source,
      status: found ? 'known' : 'missing',
      productName: found?.name || '',
      createdAt: now(),
    })

    if (!found) {
      setStatus('missing')
    } else {
      setStatus('known')
      setNewProduct({
        name: found.name || '',
        location: found.location || '',
        stock: Number(found.stock ?? 0),
      })
    }

    setLoading(false)
  }

  const saveNewProduct = async () => {
    if (!code || !safeText(newProduct.name)) return
    await setDoc(doc(db, PRODUCT_COLLECTION, code), {
      code,
      name: safeText(newProduct.name),
      location: safeText(newProduct.location),
      stock: Number(newProduct.stock || 0),
      updatedAt: now(),
      createdAt: now(),
    })
    setProduct({
      code,
      name: safeText(newProduct.name),
      location: safeText(newProduct.location),
      stock: Number(newProduct.stock || 0),
    })
    setStatus('created')
    await addDoc(collection(db, SCAN_COLLECTION), {
      code,
      source: 'create-product',
      status: 'created',
      productName: safeText(newProduct.name),
      createdAt: now(),
    })
  }

  const changeStock = async (delta) => {
    if (!product?.code) return
    const qty = Math.max(1, Number(adjustQty || 1))
    await updateDoc(doc(db, PRODUCT_COLLECTION, product.code), {
      stock: increment(delta * qty),
      updatedAt: now(),
    })
    await addDoc(collection(db, SCAN_COLLECTION), {
      code: product.code,
      source: 'manual-adjustment',
      status: 'known',
      productName: product.name,
      quantity: delta * qty,
      action: delta > 0 ? 'add' : 'remove',
      createdAt: now(),
    })
    const refreshed = await refreshProduct(product.code)
    if (refreshed) setProduct(refreshed)
    setStatus(delta > 0 ? 'added' : 'removed')
  }

  const activeLabel =
    status === 'known'
      ? 'Produkt znaleziony'
      : status === 'missing'
        ? 'Nieznany kod'
        : status === 'created'
          ? 'Produkt dodany'
          : status === 'looking-up'
            ? 'Szukam w bazie'
            : 'Czekam na skan'

  return (
    <div className="pageGrid">
      <div className="stack">
        <SectionHeader
          title="Skaner"
          subtitle="Na iPhonie włącz kamerę, zeskanuj kod i zapisz go do Firestore. Panel PC zobaczy to natychmiast."
          action={
            <button className="ghostBtn" onClick={() => navigate('/pc')}>
              <Warehouse size={16} />
              Panel PC
            </button>
          }
        />

        <div className="heroGrid">
          <StatCard icon={ScanBarcode} label="Status" value={activeLabel} tone="blue" />
          <StatCard icon={Layers3} label="Ostatni kod" value={lastScan?.code || '—'} tone="violet" />
          <StatCard icon={ListChecks} label="Historia" value={history.length} tone="green" />
        </div>

        <div className="grid2">
          <div className="panelCard">
            <h3>Wpisz kod ręcznie</h3>
            <div className="inputRow">
              <input
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="np. 5901234123457"
              />
              <button className="primaryBtn" onClick={() => scanBarcode(manualCode, 'manual')}>
                <Search size={16} />
                Szukaj
              </button>
            </div>
          </div>

          <div className="panelCard">
            <h3>Ostatni skan</h3>
            <div className="scanResult">
              <div className="resultCode">{lastScan?.code || '—'}</div>
              <div className="resultMeta">Źródło: {lastScan?.source || '—'}</div>
              <div className="resultMeta">Czas: {lastScan ? fmt(lastScan.at) : '—'}</div>
            </div>
          </div>
        </div>

        <div className="grid2">
          <div className="panelCard">
            <h3>Produkt</h3>
            {product ? (
              <div className="productHero">
                <div>
                  <div className="productName">{product.name}</div>
                  <div className="muted">Kod: {product.code}</div>
                  <div className="muted">Lokalizacja: {product.location || '—'}</div>
                </div>
                <div className="stockBadge">{product.stock ?? 0} szt.</div>
              </div>
            ) : (
              <div className="emptyState">
                <div className="emptyIcon"><Box size={22} /></div>
                <strong>Nie znaleziono produktu</strong>
                <span>Dodaj nazwę i ilość, a system zapisze produkt do bazy.</span>
              </div>
            )}
          </div>

          <div className="panelCard">
            <h3>Akcje</h3>
            <div className="qtyRow">
              <span>Ilość</span>
              <input
                type="number"
                min="1"
                value={adjustQty}
                onChange={(e) => setAdjustQty(e.target.value)}
              />
            </div>
            <div className="actionRow">
              <button
                className="positiveBtn"
                disabled={!product}
                onClick={() => changeStock(1)}
              >
                <Plus size={16} />
                Dodaj
              </button>
              <button
                className="dangerBtn"
                disabled={!product}
                onClick={() => changeStock(-1)}
              >
                <Trash2 size={16} />
                Usuń
              </button>
            </div>

            {!product ? (
              <div className="newProductForm">
                <input
                  value={newProduct.name}
                  onChange={(e) => setNewProduct((p) => ({ ...p, name: e.target.value }))}
                  placeholder="Nazwa produktu"
                />
                <input
                  value={newProduct.location}
                  onChange={(e) => setNewProduct((p) => ({ ...p, location: e.target.value }))}
                  placeholder="Lokalizacja, np. A-02-15"
                />
                <input
                  type="number"
                  min="0"
                  value={newProduct.stock}
                  onChange={(e) => setNewProduct((p) => ({ ...p, stock: e.target.value }))}
                  placeholder="Ilość początkowa"
                />
                <button className="primaryBtn" onClick={saveNewProduct} disabled={!code || !safeText(newProduct.name)}>
                  <Plus size={16} />
                  Zapisz produkt
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      <div className="sideColumn">
        <CameraPanel onScan={scanBarcode} />

        <div className="panelCard">
          <h3>Ostatnie skany</h3>
          <div className="list">
            {history.map((item) => (
              <motion.div
                key={item.id}
                className={`listItem ${item.status === 'missing' ? 'warn' : ''}`}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
              >
                <div>
                  <strong>{item.code}</strong>
                  <span>{item.productName || item.source}</span>
                </div>
                <small>{fmt(item.createdAt)}</small>
              </motion.div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

function DashboardPage() {
  const [products, setProducts] = useState([])
  const [scans, setScans] = useState([])

  useEffect(() => {
    const unsub1 = onSnapshot(
      query(collection(db, PRODUCT_COLLECTION), orderBy('updatedAt', 'desc'), limit(10)),
      (snap) => setProducts(snap.docs.map((d) => ({ id: d.id, ...d.data() })))
    )
    const unsub2 = onSnapshot(
      query(collection(db, SCAN_COLLECTION), orderBy('createdAt', 'desc'), limit(12)),
      (snap) => setScans(snap.docs.map((d) => ({ id: d.id, ...d.data() })))
    )
    return () => {
      unsub1()
      unsub2()
    }
  }, [])

  const missing = scans.filter((s) => s.status === 'missing').length
  const known = scans.filter((s) => s.status === 'known').length

  return (
    <div className="pageGrid">
      <div className="stack">
        <SectionHeader
          title="Panel PC"
          subtitle="Widok dla komputera. Tu masz podgląd bieżących skanów, produkty i szybkie statystyki."
        />

        <div className="heroGrid">
          <StatCard icon={Warehouse} label="Produkty" value={products.length} tone="blue" />
          <StatCard icon={ScanBarcode} label="Znane skany" value={known} tone="green" />
          <StatCard icon={Layers3} label="Nieznane skany" value={missing} tone="violet" />
        </div>

        <div className="grid2">
          <div className="panelCard">
            <h3>Najświeższe skany</h3>
            <div className="list">
              {scans.map((scan) => (
                <div key={scan.id} className={`listItem ${scan.status === 'missing' ? 'warn' : ''}`}>
                  <div>
                    <strong>{scan.code}</strong>
                    <span>{scan.productName || 'nieznany produkt'}</span>
                  </div>
                  <small>{fmt(scan.createdAt)}</small>
                </div>
              ))}
            </div>
          </div>

          <div className="panelCard">
            <h3>Produkty w bazie</h3>
            <div className="productList">
              {products.map((product) => (
                <div key={product.code} className="productRow">
                  <div>
                    <strong>{product.name}</strong>
                    <span>{product.code}</span>
                  </div>
                  <div>{product.location || '—'}</div>
                  <div className="stockBadge small">{product.stock ?? 0} szt.</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="sideColumn">
        <div className="panelCard">
          <h3>Szybka instrukcja</h3>
          <div className="bulletList">
            <div><span>1</span> Otwórz /scan na iPhonie.</div>
            <div><span>2</span> Zeskanuj kod aparatem.</div>
            <div><span>3</span> Zobacz wynik tutaj na PC.</div>
            <div><span>4</span> Dodaj nowy produkt, jeśli kod nie istnieje.</div>
          </div>
        </div>

        <div className="panelCard">
          <h3>Ostatni znany produkt</h3>
          {products[0] ? (
            <div className="productHero column">
              <div>
                <div className="productName">{products[0].name}</div>
                <div className="muted">{products[0].location || '—'}</div>
              </div>
              <div className="stockBadge">{products[0].stock ?? 0} szt.</div>
            </div>
          ) : (
            <div className="emptyState compact">
              <strong>Brak produktów</strong>
              <span>Dodaj pierwszy produkt ze skanera.</span>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function ProductsPage() {
  const [products, setProducts] = useState([])
  const [search, setSearch] = useState('')
  const [form, setForm] = useState({ code: '', name: '', location: '', stock: 1 })

  useEffect(() => {
    const unsub = onSnapshot(
      query(collection(db, PRODUCT_COLLECTION), orderBy('updatedAt', 'desc')),
      (snap) => setProducts(snap.docs.map((d) => ({ id: d.id, ...d.data() })))
    )
    return unsub
  }, [])

  const filtered = products.filter((p) => {
    const needle = search.toLowerCase().trim()
    if (!needle) return true
    return [p.code, p.name, p.location].some((value) =>
      String(value || '').toLowerCase().includes(needle)
    )
  })

  const saveProduct = async () => {
    const code = safeText(form.code)
    if (!code || !safeText(form.name)) return
    await setDoc(doc(db, PRODUCT_COLLECTION, code), {
      code,
      name: safeText(form.name),
      location: safeText(form.location),
      stock: Number(form.stock || 0),
      updatedAt: now(),
      createdAt: now(),
    })
    setForm({ code: '', name: '', location: '', stock: 1 })
  }

  const changeStock = async (product, delta) => {
    await updateDoc(doc(db, PRODUCT_COLLECTION, product.code), {
      stock: increment(delta),
      updatedAt: now(),
    })
    await addDoc(collection(db, SCAN_COLLECTION), {
      code: product.code,
      source: 'products-page',
      status: 'known',
      productName: product.name,
      quantity: delta,
      action: delta > 0 ? 'add' : 'remove',
      createdAt: now(),
    })
  }

  return (
    <div className="stack">
      <SectionHeader
        title="Produkty"
        subtitle="Baza produktów. Możesz dodać produkt ręcznie, wyszukać go i zmienić stan."
      />

      <div className="panelCard">
        <h3>Dodaj produkt ręcznie</h3>
        <div className="formGrid">
          <input placeholder="Kod kreskowy" value={form.code} onChange={(e) => setForm((p) => ({ ...p, code: e.target.value }))} />
          <input placeholder="Nazwa produktu" value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} />
          <input placeholder="Lokalizacja" value={form.location} onChange={(e) => setForm((p) => ({ ...p, location: e.target.value }))} />
          <input type="number" min="0" placeholder="Ilość" value={form.stock} onChange={(e) => setForm((p) => ({ ...p, stock: e.target.value }))} />
        </div>
        <div className="right">
          <button className="primaryBtn" onClick={saveProduct}>
            <Plus size={16} />
            Zapisz produkt
          </button>
        </div>
      </div>

      <div className="panelCard">
        <div className="inputRow">
          <input
            placeholder="Szukaj po kodzie, nazwie albo lokalizacji…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="table">
          {filtered.map((p) => (
            <div key={p.code} className="tableRow">
              <div>
                <strong>{p.name}</strong>
                <span>{p.code}</span>
              </div>
              <div>{p.location || '—'}</div>
              <div className="stockBadge small">{p.stock ?? 0} szt.</div>
              <div className="rowActions">
                <button className="ghostBtn small" onClick={() => changeStock(p, 1)}>
                  <Plus size={14} />
                </button>
                <button className="ghostBtn small" onClick={() => changeStock(p, -1)}>
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
          {!filtered.length ? <div className="emptyState compact"><strong>Brak wyników</strong><span>Spróbuj innej frazy.</span></div> : null}
        </div>
      </div>
    </div>
  )
}

function HistoryPage() {
  const [scans, setScans] = useState([])
  const [filter, setFilter] = useState('all')

  useEffect(() => {
    const unsub = onSnapshot(
      query(collection(db, SCAN_COLLECTION), orderBy('createdAt', 'desc'), limit(50)),
      (snap) => setScans(snap.docs.map((d) => ({ id: d.id, ...d.data() })))
    )
    return unsub
  }, [])

  const visible = scans.filter((s) => filter === 'all' || s.status === filter)

  return (
    <div className="stack">
      <SectionHeader
        title="Historia"
        subtitle="Wszystkie skany, w tym nieznane kody i dodawanie nowych produktów."
      />

      <div className="panelCard">
        <div className="filterRow">
          {[
            ['all', 'Wszystko'],
            ['known', 'Znane'],
            ['missing', 'Nieznane'],
            ['created', 'Dodane'],
          ].map(([key, label]) => (
            <button
              key={key}
              className={`chipBtn ${filter === key ? 'active' : ''}`}
              onClick={() => setFilter(key)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="list long">
          {visible.map((scan) => (
            <div key={scan.id} className={`listItem ${scan.status === 'missing' ? 'warn' : ''}`}>
              <div>
                <strong>{scan.code}</strong>
                <span>
                  {scan.productName || scan.source} • {scan.status}
                </span>
              </div>
              <small>{fmt(scan.createdAt)}</small>
            </div>
          ))}
          {!visible.length ? <div className="emptyState compact"><strong>Brak historii</strong><span>Tu pojawią się skany.</span></div> : null}
        </div>
      </div>
    </div>
  )
}

function SettingsPage() {
  const [copied, setCopied] = useState(false)
  const copyConfig = async () => {
    await navigator.clipboard.writeText(JSON.stringify(firebaseConfig, null, 2))
    setCopied(true)
    setTimeout(() => setCopied(false), 1200)
  }

  return (
    <div className="stack">
      <SectionHeader
        title="Ustawienia"
        subtitle="Konfiguracja Firebase, kolekcje i krótkie wskazówki do wdrożenia."
      />

      <div className="grid2">
        <div className="panelCard">
          <h3>Firebase</h3>
          <div className="codeBlock">
            <pre>{`projectId: ${firebaseConfig.projectId}
authDomain: ${firebaseConfig.authDomain}
storageBucket: ${firebaseConfig.storageBucket}`}</pre>
          </div>
          <button className="primaryBtn" onClick={copyConfig}>
            <ClipboardCopy size={16} />
            {copied ? 'Skopiowano' : 'Kopiuj config Firebase'}
          </button>
        </div>

        <div className="panelCard">
          <h3>Jak działa</h3>
          <div className="bulletList">
            <div><span>1</span> iPhone otwiera /scan.</div>
            <div><span>2</span> Kamera odczytuje kod.</div>
            <div><span>3</span> Kod zapisuje się do Firestore.</div>
            <div><span>4</span> PC widzi wszystko na żywo w /pc.</div>
          </div>
        </div>
      </div>

      <div className="panelCard">
        <h3>Na Vercel</h3>
        <p className="settingsText">
          Projekt jest gotowy do wrzucenia na Vercel. Użyj build command <code>npm run build</code> i output directory <code>dist</code>.
        </p>
      </div>
    </div>
  )
}

export default App
