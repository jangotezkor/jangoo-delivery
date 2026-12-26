import React, { useMemo } from 'react';
import { Clock, MapPin, Timer, Store } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useNow } from '../../hooks/useNow';
import { branchImage } from '../../data/branchImages';
import { branchStateText, getBranchState } from '../../utils/branchHours';

/** All active kitchens, open ones first. Closed kitchens stay viewable (menu only). */
export const KitchensTab: React.FC = () => {
  const { branches, lang, setActiveBranchModal, appSettings } = useApp();
  const ru = lang === 'ru';
  const now = useNow(60000);

  const list = useMemo(
    () =>
      branches
        .filter(b => b.status === 'active')
        .map(b => ({ branch: b, state: getBranchState(b, now) }))
        .sort((a, b) => Number(b.state.open) - Number(a.state.open)),
    [branches, now],
  );
  const minutes = appSettings.estimatedDeliveryMinutes || 30;

  return (
    <div className="p-4 pb-28 space-y-4 bg-gray-50 dark:bg-app-bg text-gray-900 dark:text-app-text min-h-screen transition-colors">
      <h2 className="text-xl font-black text-gray-900 dark:text-white">{ru ? 'Кухни' : 'Oshxonalar'}</h2>

      {list.length === 0 ? (
        <div className="text-center py-16 px-4 bg-white dark:bg-app-surface rounded-3xl border border-gray-100 dark:border-app-border">
          <Store className="w-10 h-10 text-gray-300 dark:text-app-muted mx-auto mb-3" aria-hidden="true" />
          <h3 className="text-sm font-bold">{ru ? 'Кухни не найдены' : 'Oshxonalar topilmadi'}</h3>
        </div>
      ) : (
        <ul className="space-y-4">
          {list.map(({ branch, state }) => {
            const name = ru ? branch.nameRu : branch.nameUz;
            const address = ru ? branch.addressRu : branch.addressUz;
            return (
              <li key={branch.id}>
                <button
                  type="button"
                  onClick={() => setActiveBranchModal(branch)}
                  className="w-full text-left bg-white dark:bg-app-surface border border-gray-100 dark:border-app-border rounded-3xl overflow-hidden shadow-xs active:scale-[0.99] motion-reduce:active:scale-100 transition-transform"
                >
                  <div className="relative h-32">
                    <img
                      src={branchImage(branch.id, 700)}
                      alt=""
                      loading="lazy"
                      className={`w-full h-full object-cover ${state.open ? '' : 'grayscale opacity-70'}`}
                    />
                    <span
                      className={`absolute top-3 left-3 max-w-[calc(100%-1.5rem)] truncate px-3 py-1 rounded-full text-xs font-bold ${
                        state.open ? 'bg-brand-700 text-white' : 'bg-white text-gray-800'
                      }`}
                    >
                      {branchStateText(state, lang)}
                    </span>
                  </div>
                  <div className="p-4 space-y-2">
                    <h3 className="text-base font-extrabold leading-snug break-words">{name}</h3>
                    <p className="flex items-start gap-1.5 text-xs text-gray-600 dark:text-app-muted">
                      <MapPin className="w-3.5 h-3.5 mt-0.5 shrink-0" aria-hidden="true" />
                      <span className="min-w-0 break-words">{address}</span>
                    </p>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-semibold text-gray-700 dark:text-app-text">
                      <span className="inline-flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-brand-700 dark:text-brand-400" aria-hidden="true" />
                        {branch.workHours}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Timer className="w-3.5 h-3.5 text-brand-700 dark:text-brand-400" aria-hidden="true" />
                        {ru ? `~${minutes} мин` : `~${minutes} daq`}
                      </span>
                    </div>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};
