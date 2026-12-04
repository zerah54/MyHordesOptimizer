import { Moment } from 'moment';

/** Version d'un historique (banque, carte) navigable par le sélecteur de versions. */
export interface HistoryVersion {
    id: number;
    day: number;
    update_time: Moment;
    user_name: string | null;
}
