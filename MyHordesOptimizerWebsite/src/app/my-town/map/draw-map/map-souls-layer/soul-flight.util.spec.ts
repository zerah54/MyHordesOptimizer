import { MapRoutePoint } from '../../../../_abstract_model/types/map-route.class';
import { FlightFrames, flightFrames, orderAroundSquare, PositionFrame, RotationFrame, soulHeading, zoneOutline } from './soul-flight.util';

describe('soulHeading', (): void => {
    it('starts from the raw angle', (): void => {
        expect(soulHeading(null, 1, 0)).toBe(-90);
    });

    it('follows the move direction', (): void => {
        expect(soulHeading(-90, 0, 1)).toBe(0);
    });

    it('takes the shortest way round', (): void => {
        expect(soulHeading(-170, -1, 0)).toBe(-270);
    });

    it('never turns more than half a circle', (): void => {
        for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1]]) {
            for (const previous of [-400, -170, 0, 90, 355]) {
                expect(Math.abs(soulHeading(previous, dx, dy) - previous)).toBeLessThanOrEqual(180);
            }
        }
    });
});

describe('zoneOutline', (): void => {
    const L_SHAPE: MapRoutePoint[] = [{ x: 1, y: 1 }, { x: 2, y: 1 }, { x: 1, y: 2 }];

    it('draws the outer border of an L shape with 6 segments and no inner one', (): void => {
        const path: string = zoneOutline(L_SHAPE, 0);

        expect(path).toBe('M1 1L3 1L3 2L2 2L2 3L1 3Z');
        expect(path.match(/[ML]/g)?.length).toBe(6);
    });

    it('pulls every corner inside by the inset', (): void => {
        expect(zoneOutline([{ x: 0, y: 0 }], 0.1)).toBe('M0.1 0.1L0.9 0.1L0.9 0.9L0.1 0.9Z');
    });

    it('draws one loop per separate block', (): void => {
        expect(zoneOutline([{ x: 0, y: 0 }, { x: 5, y: 5 }], 0).match(/M/g)?.length).toBe(2);
    });
});

describe('orderAroundSquare', (): void => {
    const orthogonal = (a: MapRoutePoint, b: MapRoutePoint): boolean => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1;

    it('turns clockwise from the top-left, whatever the input order', (): void => {
        const row_order: MapRoutePoint[] = [{ x: 4, y: 2 }, { x: 5, y: 2 }, { x: 4, y: 3 }, { x: 5, y: 3 }];

        const ordered: MapRoutePoint[] = orderAroundSquare(row_order);

        expect(ordered).toEqual([{ x: 4, y: 2 }, { x: 5, y: 2 }, { x: 5, y: 3 }, { x: 4, y: 3 }]);
        expect(orderAroundSquare([...row_order].reverse())).toEqual(ordered);
    });

    it('only steps orthogonally on a full square, loop included', (): void => {
        const ordered: MapRoutePoint[] = orderAroundSquare([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }]);

        ordered.forEach((cell: MapRoutePoint, i: number): void => {
            expect(orthogonal(cell, ordered[(i + 1) % ordered.length])).toBe(true);
        });
    });

    it('keeps at most one diagonal step on an L of 3 cells', (): void => {
        const ordered: MapRoutePoint[] = orderAroundSquare([{ x: 1, y: 1 }, { x: 2, y: 1 }, { x: 1, y: 2 }]);

        const diagonals: number = ordered.filter((c: MapRoutePoint, i: number): boolean => !orthogonal(c, ordered[(i + 1) % 3])).length;
        expect(diagonals).toBeLessThanOrEqual(1);
    });
});

describe('flightFrames', (): void => {
    const L_SHAPE: MapRoutePoint[] = [{ x: 1, y: 1 }, { x: 2, y: 1 }, { x: 1, y: 2 }];

    it('spends 1800 ms per cell travelled, so the diagonal leg lasts sqrt(2) straight legs', (): void => {
        const flight: FlightFrames = flightFrames(L_SHAPE);

        expect(flight.cycle).toBeCloseTo(1800 * (1 + Math.SQRT2 + 1));
        const times: number[] = flight.position.map((f: PositionFrame): number => f.offset * flight.cycle);
        [0, 1800, 1800 + 1800 * Math.SQRT2, flight.cycle].forEach((expected: number, i: number): void => {
            expect(times[i]).toBeCloseTo(expected, 3);
        });
    });

    it('returns to the first cell at the end of the cycle', (): void => {
        const flight: FlightFrames = flightFrames(L_SHAPE);

        expect(flight.position[0]).toMatchObject({ offset: 0, dx: 0, dy: 0 });
        expect(flight.position[flight.position.length - 1]).toMatchObject({ offset: 1, dx: 0, dy: 0 });
    });

    it('starts each 550 ms turn at its leg departure and holds the heading until the next', (): void => {
        const flight: FlightFrames = flightFrames(L_SHAPE);
        const second_leg_start: number = 1800 / flight.cycle;

        const turn_end: RotationFrame | undefined = flight.rotation.find((f: RotationFrame): boolean => Math.abs(f.offset - 550 / flight.cycle) < 1e-9);
        expect(turn_end).toBeDefined();
        const next_turn_start: RotationFrame | undefined = flight.rotation.find((f: RotationFrame): boolean => Math.abs(f.offset - second_leg_start) < 1e-9);
        expect(next_turn_start?.angle).toBe(turn_end?.angle);
        expect(flight.rotation[0].offset).toBe(0);
        expect(flight.rotation[flight.rotation.length - 1].offset).toBe(1);
    });
});
