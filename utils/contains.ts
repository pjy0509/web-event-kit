// Array#indexOf is ES5: IE 9–11 in IE 8 document mode do not have it.
export function contains<T>(list: T[], value: T): boolean {
    for (let i: number = 0; i < list.length; i++) {
        if (list[i] === value) return true;
    }

    return false;
}
