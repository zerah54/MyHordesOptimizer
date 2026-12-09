import moment from 'moment';

import { BURIED_RUIN_ID, HORDES_IMG_REPO } from '../../../_abstract_model/const';
import { JobEnum } from '../../../_abstract_model/enum/job.enum';
import { Cell } from '../../../_abstract_model/types/cell.class';
import { Citizen } from '../../../_abstract_model/types/citizen.class';
import { CitizenExpedition } from '../../../_abstract_model/types/citizen-expedition.class';
import { Expedition } from '../../../_abstract_model/types/expedition.class';
import { ExpeditionOrder } from '../../../_abstract_model/types/expedition-order.class';
import { ExpeditionPart } from '../../../_abstract_model/types/expedition-part.class';
import { Item } from '../../../_abstract_model/types/item.class';
import { Town } from '../../../_abstract_model/types/town.class';
import { cellPlaceLabel, cellTitle, describeOrder, memberLabel, orderCountLabel, partApLabel, partLabel, plainText } from './order-labels';

describe('order-labels', (): void => {
    it('describes a typed order with its verb and parameters', (): void => {
        const plank: Item = Object.assign(new Item(), { id: 7, img: 'plank.gif', label: { [moment.locale()]: 'Planche' } });
        const order: ExpeditionOrder = new ExpeditionOrder({ type: 'checkbox', text: '', isDone: false, position: 0, kind: 'drop', itemId: 7, quantity: 3 });

        expect(describeOrder(order, [plank], [], moment.locale())).toEqual(expect.objectContaining({
            verb: 'Déposer', rest: '×3 Planche', text: 'Déposer ×3 Planche', html: null, icon: null
        }));
    });

    it('describes excavating with the scavenger image and no parameter', (): void => {
        const order: ExpeditionOrder = new ExpeditionOrder({ type: 'checkbox', text: '', isDone: false, position: 0, kind: 'excavate' });

        expect(describeOrder(order, [], [], moment.locale())).toEqual(expect.objectContaining({
            verb: 'Excaver la zone', rest: '', text: 'Excaver la zone', html: null, img: HORDES_IMG_REPO + JobEnum.SCAVENGER.value.img, icon: null
        }));
    });

    it('describes a free text order as plain text', (): void => {
        const order: ExpeditionOrder = new ExpeditionOrder({ type: 'text', text: '<p>Rentrer <b>tôt</b></p>', isDone: false, position: 0 });

        expect(describeOrder(order, [], [], 'fr')).toEqual(expect.objectContaining({ verb: null, html: '<p>Rentrer <b>tôt</b></p>', text: 'Rentrer tôt' }));
        expect(plainText(null)).toBe('');
    });

    it('names a place by its citizen, else by its rank and job', (): void => {
        const citizens: Citizen[] = [Object.assign(new Citizen(), { id: 7, name: 'Zerah' })];

        const place: (job?: string, citizen_id?: number) => CitizenExpedition = (job?: string, citizen_id?: number): CitizenExpedition =>
            Object.assign(new CitizenExpedition(), { preinscrit_job: job, citizen_id });
        const places: CitizenExpedition[] = [place(), place('tamer'), place(), place('dig'), place('tamer')];

        expect(memberLabel(place(undefined, 7), [], citizens)).toBe('Zerah');
        expect(places.map((member: CitizenExpedition): string => memberLabel(member, places, citizens)))
            .toEqual(['Place 1', 'Apprivoiseur 1', 'Place 2', 'Fouineur 1', 'Apprivoiseur 2']);
    });

    it('waits for a place by its current label, and shows a question mark once it is gone', (): void => {
        const citizens: Citizen[] = [Object.assign(new Citizen(), { id: 7, name: 'Zerah' })];
        const free: CitizenExpedition = Object.assign(new CitizenExpedition(), { id: 11 });
        const taken: CitizenExpedition = Object.assign(new CitizenExpedition(), { id: 12, citizen_id: 7 });
        const part: ExpeditionPart = Object.assign(new ExpeditionPart(), { id: 1, citizens: [free, taken] });
        const expeditions: Expedition[] = [Object.assign(new Expedition(), { id: 3, parts: [part] })];
        const wait: (target: number) => ExpeditionOrder = (target: number): ExpeditionOrder =>
            new ExpeditionOrder({ type: 'checkbox', text: '', isDone: false, position: 0, kind: 'wait', targetExpeditionCitizenId: target });

        expect(describeOrder(wait(11), [], citizens, moment.locale(), expeditions).rest).toBe('Place 1');
        expect(describeOrder(wait(12), [], citizens, moment.locale(), expeditions).rest).toBe('Zerah');
        expect(describeOrder(wait(99), [], citizens, moment.locale(), expeditions).rest).toBe('?');
    });

    it('names a part by its expedition, its route and its rank among several', (): void => {
        const first: ExpeditionPart = Object.assign(new ExpeditionPart(), { id: 1 });
        const second: ExpeditionPart = Object.assign(new ExpeditionPart(), {
            id: 2, map_route: { id: 5, label: 'Nord', color: 'blue', cells: [], length: 0, version: 0 }
        });
        const single: Expedition = Object.assign(new Expedition(), { label: ' ', parts: [first] });
        const double: Expedition = Object.assign(new Expedition(), { label: 'Expé 1', parts: [first, second] });

        expect(partLabel(single, first)).toBe('Expédition');
        expect(partLabel(double, second)).toBe('Expé 1 · partie 2');
        expect(partLabel(double, second, true)).toBe('Expé 1 « Nord » · partie 2');
    });

    it('names the place of a cell', (): void => {
        const town: Town = Object.assign(new Town(), { town_x: 5, town_y: 5, cells: [] });
        const buried: Cell = Object.assign(new Cell(), { x: 6, y: 5, ruin_id: BURIED_RUIN_ID });
        const desert: Cell = Object.assign(new Cell(), { x: 5, y: 4, ruin_id: 0 });
        const cells: Map<string, Cell> = new Map<string, Cell>([['6,5', buried], ['5,4', desert]]);
        const context: { town: Town; ruins: []; citizens: []; locale: string } = { town, ruins: [], citizens: [], locale: 'fr' };

        expect(cellTitle({ x: 6, y: 5 }, cells, context)).toBe('[1 ; 0] · Bâtiment enseveli');
        expect(cellTitle({ x: 5, y: 4 }, cells, context)).toBe('[0 ; 1] · Désert');
        expect(cellTitle({ x: 9, y: 9 }, cells, context)).toBe('[4 ; -4]');
        expect(cellPlaceLabel({ x: 6, y: 5 }, { coordinates: '', place: 'Hôpital' }, cells)).toBe('Hôpital');
    });

    it('notes the action point a ruin visit costs', (): void => {
        const order: ExpeditionOrder = new ExpeditionOrder({ type: 'checkbox', text: '', isDone: false, position: 0, kind: 'explore' });

        expect(describeOrder(order, [], [], moment.locale())).toEqual(expect.objectContaining({ verb: 'Explorer la ruine', rest: '(1 PA)', text: 'Explorer la ruine (1 PA)' }));
    });

    it('follows a typed order with its note, after a dash', (): void => {
        const order: ExpeditionOrder = new ExpeditionOrder({ type: 'checkbox', text: '', isDone: false, position: 0, kind: 'explore', note: 'attendre que X l\'ait explorée' });

        expect(describeOrder(order, [], [], moment.locale())).toEqual(expect.objectContaining({
            rest: '(1 PA)', note: 'attendre que X l\'ait explorée', text: 'Explorer la ruine (1 PA) — attendre que X l\'ait explorée'
        }));
    });

    it('waits for another expedition by its name, by its rank without one, and shows a question mark once it is gone', (): void => {
        const expeditions: Expedition[] = [Object.assign(new Expedition(), { id: 3, label: 'Expé Z' }), Object.assign(new Expedition(), { id: 4, label: ' ' })];
        const wait: (target: number) => ExpeditionOrder = (target: number): ExpeditionOrder =>
            new ExpeditionOrder({ type: 'checkbox', text: '', isDone: false, position: 0, kind: 'wait', targetExpeditionId: target });

        expect(describeOrder(wait(3), [], [], moment.locale(), expeditions)).toEqual(expect.objectContaining({ rest: 'Expé Z', note: null, text: 'Attendre Expé Z' }));
        expect(describeOrder(wait(4), [], [], moment.locale(), expeditions).rest).toBe('Expédition 2');
        expect(describeOrder(wait(9), [], [], moment.locale(), expeditions).rest).toBe('?');
    });

    it('counts orders and cells, and says nothing without any', (): void => {
        expect(orderCountLabel(0, 0)).toBe('');
        expect(orderCountLabel(3, 2)).toBe('3 consignes sur 2 cases');
        expect(orderCountLabel(1, 1)).toBe('1 consigne sur 1 case');
    });

    it('gives the cost of a part, detailed when ruins are visited', (): void => {
        expect(partApLabel(10, 0)).toBe('10 PA');
        expect(partApLabel(10, 1)).toBe('11 PA (10 + 1)');
        expect(orderCountLabel(3, 2)).toBe('3 consignes sur 2 cases');
    });
});
