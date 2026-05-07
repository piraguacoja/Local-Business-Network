import { useState, useEffect, useCallback } from "react";
import {
  Company,
  Offer,
  getCompanies,
  getAllOffers,
  createCompany,
  createOffer,
  updateOffer,
  deleteOffer,
  resetAndReseed,
} from "@/lib/store";
import { motion, AnimatePresence } from "framer-motion";
import { Plus, ToggleLeft, ToggleRight, Trash2, ChevronDown, ChevronUp } from "lucide-react";

export default function Admin() {
  const [companies, setCompanies] = useState<Company[]>([]);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [showCompanyForm, setShowCompanyForm] = useState(false);
  const [showOfferForm, setShowOfferForm] = useState(false);
  const [newCompany, setNewCompany] = useState({ name: "", category: "", description: "", logo: "", nfcSlug: "", website: "", instagram: "", mapsUrl: "" });
  const [newOffer, setNewOffer] = useState({ companyId: "", title: "", description: "", expiresAt: "" });
  const [seeded, setSeeded] = useState(false);

  const reload = useCallback(() => {
    setCompanies(getCompanies());
    setOffers(getAllOffers());
  }, []);

  useEffect(() => { reload(); }, [reload]);

  const handleSeed = () => {
    resetAndReseed();
    reload();
    setSeeded(true);
    setTimeout(() => setSeeded(false), 2500);
  };

  const handleCreateCompany = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCompany.name || !newCompany.category || !newCompany.nfcSlug) return;
    createCompany({
      name: newCompany.name,
      category: newCompany.category,
      description: newCompany.description,
      logo: newCompany.logo,
      nfcSlug: newCompany.nfcSlug,
      subscriptionActive: true,
      socialLinks: {
        website: newCompany.website || undefined,
        instagram: newCompany.instagram || undefined,
        mapsUrl: newCompany.mapsUrl || undefined,
      },
    });
    setNewCompany({ name: "", category: "", description: "", logo: "", nfcSlug: "", website: "", instagram: "", mapsUrl: "" });
    setShowCompanyForm(false);
    reload();
  };

  const handleCreateOffer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newOffer.companyId || !newOffer.title || !newOffer.expiresAt) return;
    createOffer({
      companyId: newOffer.companyId,
      title: newOffer.title,
      description: newOffer.description,
      expiresAt: new Date(newOffer.expiresAt).toISOString(),
      isActive: true,
    });
    setNewOffer({ companyId: "", title: "", description: "", expiresAt: "" });
    setShowOfferForm(false);
    reload();
  };

  const toggleOffer = (id: string, current: boolean) => {
    updateOffer(id, { isActive: !current });
    reload();
  };

  const handleDeleteOffer = (id: string) => {
    deleteOffer(id);
    reload();
  };

  const inputCls = "w-full h-10 rounded-[8px] border border-[#e0e0e0] px-3 text-[14px] text-[#1d1d1f] tracking-[-0.224px] outline-none focus:border-[#0066cc] transition-colors bg-white";
  const labelCls = "text-[12px] font-semibold text-[#1d1d1f] tracking-[-0.12px]";

  return (
    <div className="min-h-[100dvh] bg-[#f5f5f7] font-sans text-[#1d1d1f] pb-20">
      <div className="max-w-[960px] mx-auto px-6 pt-[60px]">

        {/* Header */}
        <div className="flex items-center justify-between mb-10">
          <h1 className="text-[40px] font-semibold tracking-[-0.374px]">Admin</h1>
          <button
            onClick={handleSeed}
            className="rounded-full bg-[#1d1d1f] text-white px-[18px] py-[9px] text-[14px] tracking-[-0.224px] active:scale-95 transition-transform"
            data-testid="btn-seed"
          >
            {seeded ? "Seeded!" : "Reset & Seed"}
          </button>
        </div>

        {/* Companies */}
        <section className="bg-white rounded-[18px] border border-[#e0e0e0] p-6 mb-6">
          <div className="flex items-center justify-between mb-5">
            <h2 className="text-[20px] font-semibold tracking-[-0.374px]">
              Companies <span className="text-[#7a7a7a] font-normal">({companies.length})</span>
            </h2>
            <button
              onClick={() => setShowCompanyForm((v) => !v)}
              className="flex items-center gap-1.5 rounded-full border border-[#0066cc] text-[#0066cc] px-4 py-2 text-[14px] tracking-[-0.224px] active:scale-95 transition-transform"
              data-testid="btn-toggle-company-form"
            >
              <Plus size={14} />
              New company
              {showCompanyForm ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>
          </div>

          <AnimatePresence>
            {showCompanyForm && (
              <motion.form
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                onSubmit={handleCreateCompany}
                className="overflow-hidden mb-6"
              >
                <div className="border border-[#e0e0e0] rounded-[12px] p-5 space-y-3 bg-[#f5f5f7]">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className={labelCls}>Name *</label>
                      <input className={inputCls} value={newCompany.name} onChange={e => setNewCompany(p => ({ ...p, name: e.target.value }))} placeholder="Café Nero" required data-testid="input-company-name" />
                    </div>
                    <div className="space-y-1">
                      <label className={labelCls}>Category *</label>
                      <input className={inputCls} value={newCompany.category} onChange={e => setNewCompany(p => ({ ...p, category: e.target.value }))} placeholder="Coffee" required data-testid="input-company-category" />
                    </div>
                    <div className="space-y-1">
                      <label className={labelCls}>NFC Slug *</label>
                      <input className={inputCls} value={newCompany.nfcSlug} onChange={e => setNewCompany(p => ({ ...p, nfcSlug: e.target.value }))} placeholder="cafe-nero" required data-testid="input-company-slug" />
                    </div>
                    <div className="space-y-1">
                      <label className={labelCls}>Logo URL</label>
                      <input className={inputCls} value={newCompany.logo} onChange={e => setNewCompany(p => ({ ...p, logo: e.target.value }))} placeholder="https://..." data-testid="input-company-logo" />
                    </div>
                    <div className="space-y-1 sm:col-span-2">
                      <label className={labelCls}>Description</label>
                      <input className={inputCls} value={newCompany.description} onChange={e => setNewCompany(p => ({ ...p, description: e.target.value }))} placeholder="Short description" data-testid="input-company-desc" />
                    </div>
                    <div className="space-y-1">
                      <label className={labelCls}>Website</label>
                      <input className={inputCls} value={newCompany.website} onChange={e => setNewCompany(p => ({ ...p, website: e.target.value }))} placeholder="https://..." />
                    </div>
                    <div className="space-y-1">
                      <label className={labelCls}>Instagram handle</label>
                      <input className={inputCls} value={newCompany.instagram} onChange={e => setNewCompany(p => ({ ...p, instagram: e.target.value }))} placeholder="@handle" />
                    </div>
                  </div>
                  <div className="flex gap-2 pt-1">
                    <button type="submit" className="rounded-full bg-[#0066cc] text-white px-[18px] py-[8px] text-[14px] tracking-[-0.224px] active:scale-95 transition-transform" data-testid="btn-create-company">
                      Create company
                    </button>
                    <button type="button" onClick={() => setShowCompanyForm(false)} className="rounded-full border border-[#e0e0e0] text-[#7a7a7a] px-[18px] py-[8px] text-[14px] tracking-[-0.224px]">
                      Cancel
                    </button>
                  </div>
                </div>
              </motion.form>
            )}
          </AnimatePresence>

          <div className="flex flex-col gap-3">
            {companies.length === 0 ? (
              <p className="text-[14px] text-[#7a7a7a] tracking-[-0.224px]">
                No companies yet. Click "Reset & Seed" to add sample data.
              </p>
            ) : (
              companies.map((c) => (
                <div key={c.id} className="flex items-center gap-4 p-4 border border-[#e0e0e0] rounded-[12px]" data-testid={`row-company-${c.id}`}>
                  {c.logo && <img src={c.logo} alt={c.name} className="w-10 h-10 rounded-[8px] object-cover flex-shrink-0" />}
                  <div className="flex-1 min-w-0">
                    <p className="text-[14px] font-semibold tracking-[-0.224px] truncate">{c.name}</p>
                    <p className="text-[12px] text-[#7a7a7a] tracking-[-0.12px]">
                      /{c.nfcSlug} · {c.category}
                    </p>
                  </div>
                  <span className={`text-[12px] font-semibold rounded-full px-3 py-1 ${c.subscriptionActive ? "bg-[#e8f4ee] text-[#1a7f4e]" : "bg-[#f5f5f7] text-[#7a7a7a]"}`}>
                    {c.subscriptionActive ? "Active" : "Inactive"}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Offers */}
        <section className="bg-white rounded-[18px] border border-[#e0e0e0] p-6">
          <div className="flex items-center justify-between mb-5">
            <h2 className="text-[20px] font-semibold tracking-[-0.374px]">
              Offers <span className="text-[#7a7a7a] font-normal">({offers.length})</span>
            </h2>
            <button
              onClick={() => setShowOfferForm((v) => !v)}
              className="flex items-center gap-1.5 rounded-full border border-[#0066cc] text-[#0066cc] px-4 py-2 text-[14px] tracking-[-0.224px] active:scale-95 transition-transform"
              data-testid="btn-toggle-offer-form"
            >
              <Plus size={14} />
              New offer
              {showOfferForm ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>
          </div>

          <AnimatePresence>
            {showOfferForm && (
              <motion.form
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                onSubmit={handleCreateOffer}
                className="overflow-hidden mb-6"
              >
                <div className="border border-[#e0e0e0] rounded-[12px] p-5 space-y-3 bg-[#f5f5f7]">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1 sm:col-span-2">
                      <label className={labelCls}>Company *</label>
                      <select
                        className={inputCls}
                        value={newOffer.companyId}
                        onChange={e => setNewOffer(p => ({ ...p, companyId: e.target.value }))}
                        required
                        data-testid="select-offer-company"
                      >
                        <option value="">Select a company</option>
                        {companies.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className={labelCls}>Title *</label>
                      <input className={inputCls} value={newOffer.title} onChange={e => setNewOffer(p => ({ ...p, title: e.target.value }))} placeholder="Free Croissant" required data-testid="input-offer-title" />
                    </div>
                    <div className="space-y-1">
                      <label className={labelCls}>Expires at *</label>
                      <input type="date" className={inputCls} value={newOffer.expiresAt} onChange={e => setNewOffer(p => ({ ...p, expiresAt: e.target.value }))} required data-testid="input-offer-expires" />
                    </div>
                    <div className="space-y-1 sm:col-span-2">
                      <label className={labelCls}>Description</label>
                      <input className={inputCls} value={newOffer.description} onChange={e => setNewOffer(p => ({ ...p, description: e.target.value }))} placeholder="Offer details..." data-testid="input-offer-desc" />
                    </div>
                  </div>
                  <div className="flex gap-2 pt-1">
                    <button type="submit" className="rounded-full bg-[#0066cc] text-white px-[18px] py-[8px] text-[14px] tracking-[-0.224px] active:scale-95 transition-transform" data-testid="btn-create-offer">
                      Create offer
                    </button>
                    <button type="button" onClick={() => setShowOfferForm(false)} className="rounded-full border border-[#e0e0e0] text-[#7a7a7a] px-[18px] py-[8px] text-[14px] tracking-[-0.224px]">
                      Cancel
                    </button>
                  </div>
                </div>
              </motion.form>
            )}
          </AnimatePresence>

          <div className="flex flex-col gap-3">
            {offers.length === 0 ? (
              <p className="text-[14px] text-[#7a7a7a] tracking-[-0.224px]">No offers yet.</p>
            ) : (
              offers.map((o) => {
                const companyName = companies.find((c) => c.id === o.companyId)?.name ?? o.companyId;
                const isExpired = new Date(o.expiresAt) < new Date();
                return (
                  <div key={o.id} className="flex items-start justify-between gap-4 p-4 border border-[#e0e0e0] rounded-[12px]" data-testid={`row-offer-${o.id}`}>
                    <div className="flex-1 min-w-0">
                      <p className="text-[14px] font-semibold tracking-[-0.224px]">{o.title}</p>
                      <p className="text-[12px] text-[#7a7a7a] tracking-[-0.12px]">{companyName}</p>
                      <p className="text-[12px] text-[#7a7a7a] tracking-[-0.12px]">
                        Expires {new Date(o.expiresAt).toLocaleDateString()}
                        {isExpired && <span className="text-red-500 ml-1">(expired)</span>}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <button
                        onClick={() => toggleOffer(o.id, o.isActive)}
                        className="text-[#7a7a7a] hover:text-[#0066cc] transition-colors"
                        title={o.isActive ? "Deactivate" : "Activate"}
                        data-testid={`btn-toggle-offer-${o.id}`}
                      >
                        {o.isActive ? <ToggleRight size={20} className="text-[#0066cc]" /> : <ToggleLeft size={20} />}
                      </button>
                      <button
                        onClick={() => handleDeleteOffer(o.id)}
                        className="text-[#7a7a7a] hover:text-red-500 transition-colors"
                        title="Delete offer"
                        data-testid={`btn-delete-offer-${o.id}`}
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
