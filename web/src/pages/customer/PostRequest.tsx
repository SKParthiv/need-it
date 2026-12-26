import React, { useState } from 'react';
import {
  Plus,
  Trash2,
  Clock,
  MapPin,
  AlertTriangle,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  ShieldCheck,
  Zap,
  Sparkles,
  Info
} from 'lucide-react';
import { campusPickupPoints, prohibitedItemsList } from '../../data/mockData';
import { useWebApp } from '../../context/WebAppContext';
import {
  campusDateTimeInputAfter,
  formatCampusInput,
  campusInputToIso,
  formatCampusDateTime,
} from '../../utils/campusTime';

interface PostRequestProps {
  onNavigate: (path: string) => void;
  onPostSuccess: (newOrderId: string) => void;
}

export const PostRequest: React.FC<PostRequestProps> = ({
  onNavigate,
  onPostSuccess
}) => {
  const { addOrder, currentUser } = useWebApp();
  const [currentStep, setCurrentStep] = useState(1);

  // Form State
  const [items, setItems] = useState([
    { name: '', quantity: 1, expectedPrice: '', notes: '' }
  ]);
  const [prohibitedError, setProhibitedError] = useState<string | null>(null);

  const [neededByTime, setNeededByTime] = useState(() => campusDateTimeInputAfter(4));
  const [isUrgent, setIsUrgent] = useState(false);
  const [postError, setPostError] = useState('');
  const [isPosting, setIsPosting] = useState(false);

  const [brandNotes, setBrandNotes] = useState('');

  const [pickupPoint, setPickupPoint] = useState(campusPickupPoints[2].name);

  const nonVegKeywords = [
    'chicken', 'meat', 'mutton', 'fish', 'egg', 'eggs', 'non veg', 'nonveg',
    'beef', 'pork', 'seafood', 'prawn', 'prawns', 'shrimp', 'crab', 'shawarma',
    'lamb', 'goat', 'turkey', 'duck', 'bacon', 'ham', 'sausage', 'salami',
    'pepperoni', 'tuna', 'sardine', 'anchovy', 'squid', 'octopus', 'lobster',
  ];
  const normalizedText = (text: string) =>
    ` ${text.toLowerCase().replace(/[\W_]+/g, ' ').trim()} `;
  const checkNonVegetarian = (text: string) => {
    const normalized = normalizedText(text);
    for (const term of nonVegKeywords) {
      const normalizedTerm = normalizedText(term).trim();
      if (normalized.includes(` ${normalizedTerm} `)) {
        return `"${term}" is strictly prohibited. Non-vegetarian food items are NOT permitted on campus premises.`;
      }
    }
    return null;
  };

  const checkProhibited = (text: string) => {
    const nonVegetarianError = checkNonVegetarian(text);
    if (nonVegetarianError) return nonVegetarianError;
    const lower = text.toLowerCase();
    const banned = ['alcohol', 'beer', 'vodka', 'whiskey', 'wine', 'cigarette', 'vape', 'tobacco', 'weed', 'knife', 'drug', 'medicine', 'prescription'];
    for (const b of banned) {
      if (lower.includes(b)) {
        return `"${b}" is prohibited under university campus rules. Orders containing banned substances cannot be posted.`;
      }
    }
    return null;
  };

  const findFormProhibition = (nextItems = items, nextBrandNotes = brandNotes) => {
    for (const item of nextItems) {
      const itemError = checkProhibited(item.name);
      if (itemError) return itemError;
      const notesError = checkNonVegetarian(item.notes);
      if (notesError) return notesError;
    }
    return checkNonVegetarian(nextBrandNotes);
  };

  const handleItemChange = (index: number, field: string, value: any) => {
    const updated = [...items];
    (updated[index] as any)[field] = value;
    setItems(updated);
    if (field === 'name' || field === 'notes') {
      setProhibitedError(findFormProhibition(updated));
    }
  };

  const addItemRow = () => {
    setItems([...items, { name: '', quantity: 1, expectedPrice: '', notes: '' }]);
  };

  const removeItemRow = (idx: number) => {
    if (items.length > 1) {
      const updated = items.filter((_, i) => i !== idx);
      setItems(updated);
      setProhibitedError(findFormProhibition(updated));
    }
  };

  const handleSubmitOrder = async () => {
    const contentError = findFormProhibition();
    if (contentError) {
      setProhibitedError(contentError);
      setPostError(contentError);
      return;
    }
    const orderItems = items.filter((item) => item.name.trim().length > 0);
    if (
      orderItems.length === 0 ||
      orderItems.some((item) =>
        !Number.isInteger(Number(item.expectedPrice)) ||
        Number(item.expectedPrice) <= 0 ||
        !Number.isInteger(Number(item.quantity)) ||
        Number(item.quantity) < 1 ||
        Number(item.quantity) > 10
      )
    ) {
      setPostError('Add at least one item and enter a positive whole-rupee price and quantity for each item.');
      return;
    }
    let neededByAt: string;
    try {
      neededByAt = campusInputToIso(neededByTime);
    } catch (error: any) {
      setPostError(error?.message || 'Choose a valid delivery deadline.');
      return;
    }
    if (new Date(neededByAt).getTime() <= Date.now()) {
      setPostError('Choose a delivery deadline in the future.');
      return;
    }
    setPostError('');
    setIsPosting(true);
    try {
    const calculatedItemCost = orderItems.reduce(
      (sum, it) => sum + Number(it.expectedPrice) * Number(it.quantity),
      0
    );

    const createdOrder = await addOrder({
      customerName: currentUser.name,
      customerAlias: currentUser.alias || 'Customer',
      customerHostel: currentUser.hostel,
      pickupPoint,
      items: orderItems.map((it, idx) => ({
        id: `item-${Date.now()}-${idx}`,
        name: it.name.trim(),
        quantity: Number(it.quantity),
        expectedPrice: Number(it.expectedPrice),
        actualPrice: undefined,
        notes: it.notes || brandNotes,
        category: 'Uncategorized',
        status: 'pending',
      })),
      category: 'Uncategorized',
      neededBy: formatCampusDateTime(neededByAt),
      neededByAt,
      isUrgent,
      isWaitingLong: false,
      helperFee: 0,
      itemCost: calculatedItemCost,
      totalCost: calculatedItemCost,
      status: 'open',
    });

    onPostSuccess(createdOrder.id);
    } catch (error: any) {
      setPostError(error?.message || 'Could not post this request. Try again.');
    } finally {
      setIsPosting(false);
    }
  };

  return (
    <div className="w-full max-w-2xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Stepper Progress Bar */}
      <div className="space-y-2">
        <div className="flex justify-between items-center text-xs font-semibold">
          <span className="text-neutral-secondary">
            Step {currentStep} of 5: {
              ['Add items', 'Time window', 'Item notes', 'Pickup point', 'Review & post'][currentStep - 1]
            }
          </span>
          <span className="text-brand-indigo dark:text-brand-indigo-darkmode font-mono">
            {Math.round((currentStep / 5) * 100)}%
          </span>
        </div>
        <div className="h-2 w-full bg-neutral-surface-alt dark:bg-slate-800 rounded-full overflow-hidden">
          <div
            className="h-full bg-brand-indigo transition-all duration-300"
            style={{ width: `${(currentStep / 5) * 100}%` }}
          />
        </div>
      </div>

      <div className="bg-white dark:bg-neutral-dark-card rounded-panel border border-neutral-border dark:border-neutral-dark-border p-6 sm:p-8 shadow-e2 space-y-6">
        {/* STEP 1: Add Items */}
        {currentStep === 1 && (
          <div className="space-y-5">
            <div>
              <h2 className="font-heading font-bold text-xl text-neutral-ink dark:text-neutral-dark-text">
                What items do you need?
              </h2>
              <p className="text-xs text-neutral-secondary mb-2">
                Specify item names, estimated store prices, and quantity.
              </p>
              <div className="p-2.5 rounded-input bg-semantic-danger-tint/60 dark:bg-semantic-danger/15 border border-semantic-danger/30 text-xs text-semantic-danger dark:text-semantic-danger-dark font-medium flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-semantic-danger" />
                <span>Strict Rule: Any non-vegetarian items (meat, chicken, fish, egg, etc.) are strictly prohibited.</span>
              </div>
            </div>

            <div className="space-y-4">
              {items.map((item, idx) => (
                <div
                  key={idx}
                  className="p-4 rounded-card bg-neutral-surface-alt/50 dark:bg-slate-800/50 border border-neutral-border dark:border-slate-700 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-neutral-secondary">
                      Item #{idx + 1}
                    </span>
                    {items.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeItemRow(idx)}
                        className="text-semantic-danger hover:text-red-700 text-xs flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Remove
                      </button>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-neutral-ink dark:text-neutral-dark-text mb-1">
                      Item Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={item.name}
                      onChange={(e) => handleItemChange(idx, 'name', e.target.value)}
                      className={`w-full h-11 px-3 rounded-input bg-white dark:bg-slate-800 border text-sm focus:outline-none transition-colors duration-150 ${
                        prohibitedError && idx === 0
                          ? 'border-semantic-danger ring-1 ring-semantic-danger/30'
                          : 'border-neutral-border dark:border-slate-700 focus:ring-2 focus:ring-brand-indigo'
                      }`}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-neutral-ink dark:text-neutral-dark-text mb-1">
                        Quantity
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={10}
                        value={item.quantity}
                        onChange={(e) => handleItemChange(idx, 'quantity', parseInt(e.target.value) || 1)}
                        className="w-full h-11 px-3 rounded-input bg-white dark:bg-slate-800 border border-neutral-border dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-brand-indigo"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-neutral-ink dark:text-neutral-dark-text mb-1">
                        Expected Price (₹) *
                      </label>
                      <input
                        type="number"
                        min={1}
                        step={1}
                        required
                        value={item.expectedPrice}
                        onChange={(e) => handleItemChange(idx, 'expectedPrice', e.target.value)}
                        className="w-full h-11 px-3 rounded-input bg-white dark:bg-slate-800 border border-neutral-border dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-brand-indigo"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs text-neutral-secondary mb-1">
                      Notes or Brand Preference (Optional)
                    </label>
                    <input
                      type="text"
                      value={item.notes}
                      onChange={(e) => handleItemChange(idx, 'notes', e.target.value)}
                      className="w-full h-10 px-3 rounded-input bg-white dark:bg-slate-800 border border-neutral-border dark:border-slate-700 text-xs"
                    />
                  </div>
                </div>
              ))}

              <button
                type="button"
                onClick={addItemRow}
                className="w-full h-10 rounded-input border-2 border-dashed border-brand-indigo/30 hover:border-brand-indigo text-brand-indigo dark:text-brand-indigo-darkmode text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>Add Another Item</span>
              </button>
            </div>
          </div>
        )}

        {/* STEP 2: Time & Urgent Flag */}
        {currentStep === 2 && (
          <div className="space-y-5">
            <div>
              <h2 className="font-heading font-bold text-xl text-neutral-ink dark:text-neutral-dark-text">
                Set the exact delivery deadline
              </h2>
              <p className="text-xs text-neutral-secondary">
                All times use Asia/Kolkata (IST). Your helper may propose a different time for your approval.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-ink dark:text-neutral-dark-text mb-1">
                Delivery deadline (IST) *
              </label>
              <input
                type="datetime-local"
                value={neededByTime}
                onChange={(e) => setNeededByTime(e.target.value)}
                min={campusDateTimeInputAfter(0)}
                required
                className="w-full h-11 px-3 rounded-input bg-neutral-surface-alt dark:bg-slate-800 border border-neutral-border dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-brand-indigo"
              />
            </div>

            {/* Urgent Flag Toggle per Section 3.6 & 5.2 */}
            <div className="p-4 rounded-card bg-semantic-danger-tint/30 dark:bg-semantic-danger/10 border border-semantic-danger/20 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-semantic-danger text-white flex items-center justify-center shrink-0">
                  <Zap className="w-4 h-4" />
                </div>
                <div>
                  <span className="font-bold text-xs text-semantic-danger dark:text-semantic-danger-dark block">
                    Mark as Urgent Request
                  </span>
                  <span className="text-[11px] text-neutral-secondary">
                    Flags red on feed. No extra fee is added to the ₹50 demo limit.
                  </span>
                </div>
              </div>

              <input
                type="checkbox"
                checked={isUrgent}
                onChange={(e) => setIsUrgent(e.target.checked)}
                className="w-5 h-5 rounded text-semantic-danger focus:ring-semantic-danger"
              />
            </div>
          </div>
        )}

        {/* STEP 3: Item notes */}
        {currentStep === 3 && (
          <div className="space-y-4">
            <div>
              <h2 className="font-heading font-bold text-xl text-neutral-ink dark:text-neutral-dark-text">
                Item notes and budget
              </h2>
              <p className="text-xs text-neutral-secondary">
                Add brand or size details for the helper. Any replacement still needs your approval.
              </p>
            </div>

            <div>
              <span className="text-[11px] text-neutral-secondary mt-1 block">
                Approved item cost plus the helper fee selected before payment cannot exceed ₹50.
              </span>
            </div>

            <div>
              <label className="block text-xs text-neutral-secondary mb-1">
                Brand / Size Specific Notes
              </label>
              <textarea
                rows={2}
                value={brandNotes}
                onChange={(e) => {
                  setBrandNotes(e.target.value);
                  setProhibitedError(findFormProhibition(items, e.target.value));
                }}
                className="w-full p-2.5 rounded-input bg-neutral-surface-alt dark:bg-slate-800 border border-neutral-border dark:border-slate-700 text-xs"
              />
            </div>
          </div>
        )}

        {/* STEP 4: Pickup Point */}
        {currentStep === 4 && (
          <div className="space-y-4">
            <div>
              <h2 className="font-heading font-bold text-xl text-neutral-ink dark:text-neutral-dark-text">
                Select Approved Campus Pickup Point
              </h2>
              <p className="text-xs text-neutral-secondary">
                Deliveries must take place at public campus common spaces.
              </p>
            </div>

            <div className="space-y-2">
              {campusPickupPoints.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPickupPoint(p.name)}
                  className={`w-full p-3.5 rounded-card border text-left flex items-center gap-3 transition-colors ${
                    pickupPoint === p.name
                      ? 'border-brand-indigo bg-brand-indigo-light/30 dark:bg-brand-indigo/15 text-brand-indigo dark:text-brand-indigo-darkmode font-semibold'
                      : 'border-neutral-border dark:border-slate-700 text-neutral-body dark:text-slate-300 hover:bg-neutral-surface-alt'
                  }`}
                >
                  <MapPin className="w-4 h-4 shrink-0 text-brand-indigo" />
                  <span className="text-sm font-medium">{p.name}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* STEP 5: Review */}
        {currentStep === 5 && (
          <div className="space-y-5">
            <div>
              <h2 className="font-heading font-bold text-xl text-neutral-ink dark:text-neutral-dark-text">
                Review & Confirm Request
              </h2>
              <p className="text-xs text-neutral-secondary">
                Only verified student helpers will see this request after posting.
              </p>
            </div>

            {/* Summary Box */}
            <div className="p-4 rounded-card bg-neutral-surface-alt dark:bg-slate-800/60 border border-neutral-border dark:border-slate-700 space-y-3 text-xs">
              <div className="flex justify-between items-start pb-2 border-b border-neutral-border dark:border-slate-700">
                <div>
                  <span className="font-bold text-sm text-neutral-ink dark:text-neutral-dark-text block">
                    {items.map((it) => `${it.quantity}x ${it.name || 'Unnamed item'}`).join(', ')}
                  </span>
                  <span className="text-neutral-secondary">
                    Item cost is an estimate; the helper fee is chosen before payment.
                  </span>
                </div>
                <span className="text-brand-indigo dark:text-brand-indigo-darkmode font-bold">
                  {isUrgent ? '⚡ Urgent' : 'Standard'}
                </span>
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-neutral-secondary">
                  <span>Pickup Location:</span>
                  <span className="font-semibold text-neutral-ink dark:text-neutral-dark-text">{pickupPoint}</span>
                </div>
                <div className="flex justify-between text-neutral-secondary">
                  <span>Needed By:</span>
                  <span className="font-semibold text-neutral-ink dark:text-neutral-dark-text">
                    {formatCampusInput(neededByTime)} (IST)
                  </span>
                </div>
              </div>
            </div>

            <div className="p-4 rounded-card bg-brand-teal-light/40 dark:bg-brand-teal/10 border border-brand-teal/20 flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-brand-teal uppercase tracking-wider block">
                  Helper fee
                </span>
                <span className="text-xs text-neutral-secondary">
                  You choose ₹20–₹50 before payment; total cap is ₹50
                </span>
              </div>
              <div className="text-right">
                <span className="font-heading font-extrabold text-lg text-brand-teal block">
                  Set at payment
                </span>
              </div>
            </div>

            <div className="p-3 rounded-input bg-brand-indigo-light/40 dark:bg-brand-indigo/10 border border-brand-indigo/20 text-xs text-brand-indigo flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                <strong>Direct payment notice:</strong> You pay the helper by UPI in advance. Need It does not hold the payment; staff manually review missed handovers and any reimbursement.
              </span>
            </div>
          </div>
        )}

        {/* Stepper Navigation Buttons */}
        {prohibitedError && (
          <div className="p-3.5 rounded-input bg-semantic-danger-tint border border-semantic-danger/30 text-xs text-semantic-danger flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold block">Prohibited Item Detected</span>
              <p>{prohibitedError}</p>
            </div>
          </div>
        )}
        {postError && <p role="alert" className="text-sm text-semantic-danger">{postError}</p>}
        <div className="pt-4 border-t border-neutral-border dark:border-slate-800 flex justify-between items-center">
          {currentStep > 1 ? (
            <button
              type="button"
              onClick={() => setCurrentStep(currentStep - 1)}
              className="h-11 px-4 rounded-btn border border-neutral-border dark:border-slate-700 text-xs font-semibold text-neutral-body dark:text-slate-300 hover:bg-neutral-surface-alt flex items-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back
            </button>
          ) : (
            <div />
          )}

          {currentStep < 5 ? (
            <button
              type="button"
              disabled={!!prohibitedError || (currentStep === 1 && items[0].name.trim() === '')}
              onClick={() => setCurrentStep(currentStep + 1)}
              className={`h-11 px-6 rounded-btn text-xs font-semibold text-white flex items-center gap-1.5 transition-colors ${
                prohibitedError || (currentStep === 1 && items[0].name.trim() === '')
                  ? 'bg-neutral-border text-neutral-disabled cursor-not-allowed'
                  : 'bg-brand-indigo hover:bg-brand-indigo-dark'
              }`}
            >
              <span>Continue</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSubmitOrder}
              disabled={isPosting || !!prohibitedError}
              className="h-12 px-7 rounded-btn bg-brand-indigo hover:bg-brand-indigo-dark text-white font-bold text-sm shadow-md transition-transform active:scale-95 disabled:opacity-50"
            >
              {isPosting ? 'Posting…' : 'Post Request to Helpers →'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
