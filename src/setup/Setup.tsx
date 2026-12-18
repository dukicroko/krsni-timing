import type { ReactNode } from 'react';
import { Link, Navigate, useParams } from 'react-router';
import {
  ChevronRight,
  Flag,
  FlagTriangleRight,
  ListOrdered,
  QrCode,
  RefreshCw,
  Share2,
  Smartphone,
  TabletSmartphone,
  Trophy,
  type LucideIcon,
} from 'lucide-react';
import { useLanguage } from '../i18n/language';
import { Back } from '../Layout';
import { NewRace } from './NewRace';

type ChoiceProps = { to: string; icon: LucideIcon; title: string; hint: string };

function Choice({ to, icon: Icon, title, hint }: ChoiceProps) {
  return (
    <Link className="choice" to={to}>
      <Icon className="choice-icon" strokeWidth={1.8} />
      <span>
        <strong>{title}</strong>
        <span>{hint}</span>
      </span>
      <ChevronRight className="chevron" strokeWidth={2.8} />
    </Link>
  );
}

type StepProps = {
  back?: { to: string; label: string };
  title: string;
  children: ReactNode;
  footer: ReactNode;
};

function Step({ back, title, children, footer }: StepProps) {
  return (
    <section className="step">
      {back && <Back {...back} />}
      <img className="mountains" src="/mountains.svg" alt="" width="820" height="200" />
      <h1>{title}</h1>
      <div className="choices">{children}</div>
      {footer}
    </section>
  );
}

export function Setup() {
  const { t } = useLanguage();
  const { phones, choice, station } = useParams();
  if (!phones) {
    return (
      <Step
        title={t.howMany}
        footer={
          <nav className="shortcuts">
            <Link to="/join">
              <QrCode />
              {t.join}
              <ChevronRight />
            </Link>
            <Link to="/races">
              <ListOrdered />
              {t.races}
              <ChevronRight />
            </Link>
          </nav>
        }
      >
        <Choice to="/new/1" icon={Smartphone} title={t.one} hint={t.oneHint} />
        <Choice to="/new/2" icon={TabletSmartphone} title={t.two} hint={t.twoHint} />
      </Step>
    );
  }

  if (phones !== '1' && phones !== '2') return <Navigate to="/" replace />;
  const solo = phones === '1';
  const base = '/new/' + phones;
  const phoneLabel = solo ? t.one : t.two;

  if (!choice) {
    return (
      <Step
        title={t.activity}
        back={{ to: '/', label: phoneLabel }}
        footer={
          <div className="trail-hint">
            <img src="/trail.svg" alt="" width="320" height="60" />
            <p>{solo ? t.soloHint : t.pairHint}</p>
          </div>
        }
      >
        <Choice to={base + '/race'} icon={Trophy} title={t.race} hint={t.raceHint} />
        <Choice to={base + '/training'} icon={RefreshCw} title={t.training} hint={t.trainingHint} />
      </Step>
    );
  }

  if (choice === 'race') {
    return (
      <Step
        title={t.raceFormat}
        back={{ to: base, label: phoneLabel + ' / ' + t.race }}
        footer={
          <p className="step-hint">
            <Flag />
            {t.manual}
          </p>
        }
      >
        <Choice
          to={base + '/single'}
          icon={FlagTriangleRight}
          title={t.single}
          hint={t.singleHint}
        />
        <Choice
          to={base + '/qualification'}
          icon={Trophy}
          title={t.qualification}
          hint={t.qualificationHint}
        />
      </Step>
    );
  }

  if (choice !== 'single' && choice !== 'qualification' && choice !== 'training') {
    return <Navigate to={base} replace />;
  }

  const formatPath = base + '/' + choice;
  const previous = choice === 'training' ? base : base + '/race';
  if (!solo && !station) {
    return (
      <Step
        title={t.whichStation}
        back={{ to: previous, label: t.two + ' / ' + t[choice] }}
        footer={
          <p className="step-hint">
            <Share2 />
            {t.shareHint}
          </p>
        }
      >
        <Choice to={formatPath + '/start'} icon={Flag} title={t.start} hint={t.startHint} />
        <Choice
          to={formatPath + '/finish'}
          icon={FlagTriangleRight}
          title={t.finish}
          hint={t.finishHint}
        />
      </Step>
    );
  }

  if (solo) return <NewRace phones={1} format={choice} station="solo" back={previous} />;
  if (station !== 'start' && station !== 'finish') return <Navigate to={formatPath} replace />;
  return <NewRace phones={2} format={choice} station={station} back={formatPath} />;
}
