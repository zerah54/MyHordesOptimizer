/**
 * Lecteur du filtre sérialisé d'une `MatTableDataSource` : le prédicat est appelé pour chaque ligne avec la même chaîne,
 * qui n'est désérialisée qu'à son changement.
 * @returns {(filter: string) => T} Lecteur, à garder par tableau.
 */
export function createFilterReader<T>(): (filter: string) => T {
    let last_filter: string | null = null;
    let last_value: T;
    return (filter: string): T => {
        if (filter !== last_filter) {
            last_value = JSON.parse(filter.toLowerCase());
            last_filter = filter;
        }
        return last_value;
    };
}
