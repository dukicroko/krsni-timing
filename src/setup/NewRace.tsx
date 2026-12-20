import { useNavigate } from 'react-router';
import { api } from '../api';
import { Back } from '../Layout';
import { useLanguage } from '../i18n/language';
import type { RaceDetails, RaceSetup } from '../race';
import { rememberOrganizer } from '../races/access';
import { DetailsForm } from './DetailsForm';

type Props = Pick<RaceSetup, 'format' | 'phones' | 'station'> & { back: string };

export function NewRace({ back, phones, format, station }: Props) {
  const { t } = useLanguage();
  const navigate = useNavigate();

  async function create(details: RaceDetails) {
    const { race, ...access } = await api.create({ ...details, phones, format, station });
    const persisted = rememberOrganizer(race.id, access);
    await navigate('/races/' + race.id + '?tab=riders', {
      replace: true,
      state: { created: true, persisted },
    });
  }

  return (
    <section className="page">
      <Back to={back} label={phones === 1 ? t.one : t.two} />
      <div>
        <p className="eyebrow">
          {t[format]} · {t[station]}
        </p>
        <h1>{t.details}</h1>
      </div>
      <DetailsForm onSave={create} />
    </section>
  );
}
