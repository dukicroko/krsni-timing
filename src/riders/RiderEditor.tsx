import { useState, type KeyboardEvent } from 'react';
import { Trash2, UserRoundMinus, UserRoundPlus } from 'lucide-react';
import { riderKey } from '../board/riderRules';
import { categories, type Board, type Category, type Dispatch, type Rider } from '../board/types';
import { useLabels } from './labels';
import { nextBib } from './roster';

type Props = {
  board: Board;
  dispatch: Dispatch;
  rider?: Rider;
  defaultName?: string;
  onClose: () => void;
};

export function CategoryButtons({
  value,
  choose,
}: {
  value?: Category;
  choose: (value: Category) => void;
}) {
  return (
    <div className="rider-categories">
      {categories.map((category) => (
        <button
          key={category}
          type="button"
          aria-pressed={category === value}
          onClick={() => choose(category)}
        >
          {category}
        </button>
      ))}
    </div>
  );
}

function dismissOnEnter(event: KeyboardEvent<HTMLFormElement>) {
  if (
    event.key === 'Enter' &&
    event.target instanceof HTMLInputElement &&
    !event.nativeEvent.isComposing
  ) {
    event.preventDefault();
    event.target.blur();
  }
}

export function RiderEditor({ board, dispatch, rider, defaultName, onClose }: Props) {
  const t = useLabels();
  const [category, setCategory] = useState(rider?.category);
  const [error, setError] = useState('');
  const runs = board.runs.filter((run) => run.riderId === rider?.id);
  const onTrack = runs.some((run) => run.status === 'racing');
  const action = rider?.withdrawn ? 'restore' : runs.length ? 'withdraw' : 'remove';

  function save(form: HTMLFormElement | null) {
    if (!form?.reportValidity()) return;
    if (!category) return setError(t.choose);
    const data = new FormData(form);
    const name = String(data.get('riderName')).trim();
    const club = String(data.get('club')).trim();
    const bib = Number(data.get('bib'));
    const others = board.riders.filter((entry) => entry.id !== rider?.id);
    if (!name) return setError(t.malformed);
    if (others.some((entry) => entry.bib === bib)) return setError(t.bibTaken);
    if (others.some((entry) => riderKey(entry) === riderKey({ name, club })))
      return setError(t.duplicate);

    const entry = {
      id: rider?.id ?? crypto.randomUUID(),
      withdrawn: rider?.withdrawn ?? false,
      name,
      club,
      bib,
      category,
    };
    const accepted = rider
      ? dispatch({ type: 'edit', rider: entry })
      : dispatch({ type: 'add', riders: [entry] });
    if (accepted) onClose();
    else setError(t.changed);
  }

  function changeStatus() {
    if (!rider) return;
    if (action !== 'restore' && !window.confirm(t[action] + '?\n' + rider.name)) return;
    if (dispatch({ type: action, riderId: rider.id })) onClose();
    else setError(t.changed);
  }

  return (
    <form
      className="grid gap-4"
      autoComplete="off"
      onSubmit={(event) => event.preventDefault()}
      onKeyDown={dismissOnEnter}
    >
      <label>
        {t.name}
        <input
          name="riderName"
          defaultValue={rider?.name ?? defaultName}
          required
          maxLength={80}
          enterKeyHint="done"
        />
      </label>
      <label>
        {t.club}
        <input name="club" defaultValue={rider?.club} maxLength={80} enterKeyHint="done" />
      </label>
      <fieldset>
        <legend className="mb-2">{t.category}</legend>
        <CategoryButtons value={category} choose={setCategory} />
      </fieldset>
      <label>
        {t.bib}
        <input
          name="bib"
          type="number"
          inputMode="numeric"
          min={1}
          max={9999}
          required
          defaultValue={rider?.bib ?? nextBib(board.riders)}
          enterKeyHint="done"
        />
      </label>
      <p className="muted">{t.privacy}</p>
      {error && <p role="alert">{error}</p>}
      <button type="button" className="primary" onClick={(event) => save(event.currentTarget.form)}>
        {rider ? t.save : t.addOne}
      </button>
      {rider &&
        (onTrack ? (
          <p className="muted">{t.onTrack}</p>
        ) : (
          <div className="grid gap-1">
            <button
              type="button"
              className={action === 'restore' ? 'secondary' : 'danger'}
              onClick={changeStatus}
            >
              {action === 'remove' ? (
                <Trash2 size={19} />
              ) : action === 'withdraw' ? (
                <UserRoundMinus size={19} />
              ) : (
                <UserRoundPlus size={19} />
              )}
              {t[action]}
            </button>
            {action === 'withdraw' && <p className="muted text-center">{t.keepTimes}</p>}
          </div>
        ))}
    </form>
  );
}
