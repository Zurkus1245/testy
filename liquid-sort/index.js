/**
 * Головоломка "сортировка жидкостей"
 * Реализация алгоритма решения с визуализацией ходов
 */

class LiquidSorter {
    constructor(tubes, volume = 4) {
        this.tubes = tubes.map(tube => [...tube]); // копируем массив
        this.volume = volume;
        this.moves = [];
        this.step = 0;
    }

    /**
     * Проверяет, отсортированы ли пробирки
     */
    isSolved() {
        return this.tubes.every(tube => {
            if (tube.length === 0) return true; // пустая пробирка
            if (tube.length !== this.volume) return false; // неполная пробирка
            return tube.every(color => color === tube[0]); // все капли одного цвета
        });
    }

    /**
     * Проверяет, можно ли перелить жидкость из fromTube в toTube
     */
    canPour(fromTube, toTube) {
        const from = this.tubes[fromTube];
        const to = this.tubes[toTube];

        // Проверяем, что в исходной пробирке есть жидкость
        if (from.length === 0) return false;

        // Проверяем, что в целевой пробирке есть место
        if (to.length >= this.volume) return false;

        // Если целевая пробирка пуста, можно переливать
        if (to.length === 0) return true;

        // Проверяем, что цвета совпадают
        const topColorFrom = from[from.length - 1];
        const topColorTo = to[to.length - 1];
        return topColorFrom === topColorTo;
    }

    /**
     * Переливает жидкость из одной пробирки в другую
     */
    pour(fromTube, toTube) {
        if (!this.canPour(fromTube, toTube)) {
            throw new Error(`Невозможно перелить из пробирки ${fromTube} в пробирку ${toTube}`);
        }

        const from = this.tubes[fromTube];
        const to = this.tubes[toTube];
        
        // Находим все капли одного цвета сверху
        const topColor = from[from.length - 1];
        let count = 0;
        for (let i = from.length - 1; i >= 0; i--) {
            if (from[i] === topColor) {
                count++;
            } else {
                break;
            }
        }

        // Определяем, сколько капель можно перелить
        const availableSpace = this.volume - to.length;
        const toPour = Math.min(count, availableSpace);

        // Переливаем капли
        for (let i = 0; i < toPour; i++) {
            const drop = from.pop();
            to.push(drop);
        }

        // Записываем ход
        this.moves.push({from: fromTube, to: toTube, count: toPour});
        this.step++;

        return true;
    }

    /**
     * Выводит текущее состояние пробирок
     */
    printState() {
        console.log(`\n=== Шаг ${this.step} ===`);
        this.tubes.forEach((tube, index) => {
            const tubeStr = tube.length === 0 ? '[Пусто]' : `[${tube.join(', ')}]`;
            console.log(`Пробирка ${index}: ${tubeStr}`);
        });
    }

    /**
     * Выводит последовательность ходов
     */
    printMoves() {
        console.log('\n=== Последовательность ходов ===');
        this.moves.forEach((move, index) => {
            console.log(`${index + 1}. (${move.from}, ${move.to}) - перелито ${move.count} капель`);
        });
    }

    /**
     * Проверяет, находится ли головоломка в тупиковом состоянии
     */
    isStuck() {
        // Проверяем, есть ли хотя бы один возможный ход
        for (let i = 0; i < this.tubes.length; i++) {
            for (let j = 0; j < this.tubes.length; j++) {
                if (i !== j && this.canPour(i, j)) {
                    return false; // Есть возможный ход
                }
            }
        }
        return true; // Нет возможных ходов
    }

    /**
     * Откатывает последние несколько ходов для выхода из тупика
     */
    rollback(steps = 3) {
        if (this.moves.length < steps) return false;
        
        console.log(`\n🔄 Откат на ${steps} ходов назад...`);
        
        // Сохраняем текущее состояние
        const currentState = this.tubes.map(tube => [...tube]);
        
        // Откатываем ходы
        for (let i = 0; i < steps && this.moves.length > 0; i++) {
            const move = this.moves.pop();
            
            // Переливаем обратно
            for (let j = 0; j < move.count; j++) {
                const drop = this.tubes[move.to].pop();
                this.tubes[move.from].push(drop);
            }
        }
        
        this.step -= steps;
        console.log(`Откат выполнен. Текущий шаг: ${this.step}`);
        return true;
    }

    /**
     * Алгоритм решения головоломки с откатами
     */
    solve() {
        console.log('Начинаем решение головоломки...');
        this.printState();

        let maxIterations = 10000; // увеличиваем лимит
        let iterations = 0;
        let stuckCount = 0;
        let lastProgressStep = 0;

        while (!this.isSolved() && iterations < maxIterations) {
            let moved = false;

            // Стратегия 1: Ищем пробирки, которые можно полностью отсортировать
            for (let i = 0; i < this.tubes.length; i++) {
                if (this.tubes[i].length === 0) continue;

                const topColor = this.tubes[i][this.tubes[i].length - 1];
                const colorCount = this.tubes[i].filter(color => color === topColor).length;

                // Если все капли в пробирке одного цвета, пропускаем
                if (colorCount === this.tubes[i].length) continue;

                // Ищем пустую пробирку для переливания
                for (let j = 0; j < this.tubes.length; j++) {
                    if (i === j) continue;
                    if (this.tubes[j].length === 0) {
                        if (this.canPour(i, j)) {
                            this.pour(i, j);
                            moved = true;
                            break;
                        }
                    }
                }
                if (moved) break;
            }

            // Стратегия 2: Объединяем капли одного цвета
            if (!moved) {
                for (let i = 0; i < this.tubes.length; i++) {
                    if (this.tubes[i].length === 0) continue;

                    const topColor = this.tubes[i][this.tubes[i].length - 1];
                    
                    for (let j = 0; j < this.tubes.length; j++) {
                        if (i === j) continue;
                        if (this.tubes[j].length === 0) continue;
                        
                        const topColorJ = this.tubes[j][this.tubes[j].length - 1];
                        if (topColor === topColorJ && this.canPour(i, j)) {
                            this.pour(i, j);
                            moved = true;
                            break;
                        }
                    }
                    if (moved) break;
                }
            }

            // Стратегия 3: Перемещаем капли в пустые пробирки для освобождения места
            if (!moved) {
                for (let i = 0; i < this.tubes.length; i++) {
                    if (this.tubes[i].length === 0) continue;
                    if (this.tubes[i].length === 1) continue; // не трогаем одиночные капли

                    const topColor = this.tubes[i][this.tubes[i].length - 1];
                    let topColorCount = 0;
                    for (let k = this.tubes[i].length - 1; k >= 0; k--) {
                        if (this.tubes[i][k] === topColor) {
                            topColorCount++;
                        } else {
                            break;
                        }
                    }

                    // Если сверху несколько капель одного цвета, ищем место для них
                    if (topColorCount > 1) {
                        for (let j = 0; j < this.tubes.length; j++) {
                            if (i === j) continue;
                            if (this.tubes[j].length === 0) {
                                if (this.canPour(i, j)) {
                                    this.pour(i, j);
                                    moved = true;
                                    break;
                                }
                            }
                        }
                        if (moved) break;
                    }
                }
            }

            // Стратегия 4: Ищем пробирки с частично отсортированными цветами
            if (!moved) {
                for (let i = 0; i < this.tubes.length; i++) {
                    if (this.tubes[i].length === 0) continue;
                    
                    // Проверяем, можно ли дополнить эту пробирку каплями того же цвета
                    const topColor = this.tubes[i][this.tubes[i].length - 1];
                    const currentCount = this.tubes[i].filter(color => color === topColor).length;
                    
                    if (currentCount < this.volume) {
                        // Ищем другие пробирки с каплями того же цвета
                        for (let j = 0; j < this.tubes.length; j++) {
                            if (i === j) continue;
                            if (this.tubes[j].length === 0) continue;
                            
                            const jTopColor = this.tubes[j][this.tubes[j].length - 1];
                            if (jTopColor === topColor && this.canPour(j, i)) {
                                this.pour(j, i);
                                moved = true;
                                break;
                            }
                        }
                        if (moved) break;
                    }
                }
            }

            // Стратегия 5: Освобождаем место, перемещая мешающие капли
            if (!moved) {
                for (let i = 0; i < this.tubes.length; i++) {
                    if (this.tubes[i].length === 0) continue;
                    
                    // Ищем пробирки, где снизу есть капли одного цвета, но сверху мешают другие
                    for (let j = 0; j < this.tubes.length; j++) {
                        if (i === j) continue;
                        if (this.tubes[j].length === 0) continue;
                        
                        // Проверяем, можно ли освободить место, перелив верхние капли
                        if (this.canPour(j, i)) {
                            this.pour(j, i);
                            moved = true;
                            break;
                        }
                    }
                    if (moved) break;
                }
            }

            if (!moved) {
                // Если не удалось сделать ход, пробуем случайный
                const nonEmptyTubes = this.tubes
                    .map((tube, index) => ({tube, index}))
                    .filter(item => item.tube.length > 0);
                
                const emptyTubes = this.tubes
                    .map((tube, index) => ({tube, index}))
                    .filter(item => item.tube.length === 0);

                if (nonEmptyTubes.length > 0 && emptyTubes.length > 0) {
                    const randomFrom = nonEmptyTubes[Math.floor(Math.random() * nonEmptyTubes.length)].index;
                    const randomTo = emptyTubes[Math.floor(Math.random() * emptyTubes.length)].index;
                    
                    if (this.canPour(randomFrom, randomTo)) {
                        this.pour(randomFrom, randomTo);
                        moved = true;
                    }
                }
            }

            iterations++;
            
            // Проверяем прогресс
            if (moved) {
                lastProgressStep = iterations;
                stuckCount = 0;
                this.printState();
            } else {
                stuckCount++;
                
                // Если застряли, пробуем откат
                if (stuckCount > 10 && iterations - lastProgressStep > 50) {
                    if (this.rollback(5)) {
                        stuckCount = 0;
                        lastProgressStep = iterations;
                    } else {
                        console.log('Не удалось выполнить откат, пробуем случайный ход...');
                        // Пробуем случайный ход
                        const nonEmptyTubes = this.tubes
                            .map((tube, index) => ({tube, index}))
                            .filter(item => item.tube.length > 0);
                        
                        if (nonEmptyTubes.length > 0) {
                            const randomFrom = nonEmptyTubes[Math.floor(Math.random() * nonEmptyTubes.length)].index;
                            const emptyTubes = this.tubes
                                .map((tube, index) => ({tube, index}))
                                .filter(item => item.tube.length === 0);
                            
                            if (emptyTubes.length > 0) {
                                const randomTo = emptyTubes[Math.floor(Math.random() * emptyTubes.length)].index;
                                if (this.canPour(randomFrom, randomTo)) {
                                    this.pour(randomFrom, randomTo);
                                    moved = true;
                                    console.log('Выполнен случайный ход для выхода из тупика');
                                }
                            }
                        }
                    }
                }
            }
            
            // Проверяем, не застряли ли мы окончательно
            if (this.isStuck()) {
                console.log('\n🚫 Обнаружен тупик! Пробуем откат...');
                if (this.rollback(10)) {
                    stuckCount = 0;
                } else {
                    console.log('Не удалось выйти из тупика даже с откатом');
                    break;
                }
            }
        }

        if (this.isSolved()) {
            console.log('\n🎉 Головоломка решена!');
            this.printMoves();
            console.log(`\nВсего ходов: ${this.moves.length}`);
        } else {
            console.log('\n❌ Не удалось решить головоломку за максимальное количество итераций');
        }
    }
}

// Исходные данные из примера
const initialTubes = [
    [2, 10, 4, 4],   // Пробирка 0
    [1, 8, 12, 8],   // Пробирка 1
    [10, 7, 5, 9],   // Пробирка 2
    [5, 3, 2, 5],    // Пробирка 3
    [6, 11, 8, 7],   // Пробирка 4
    [12, 12, 1, 2],  // Пробирка 5
    [4, 7, 8, 11],   // Пробирка 6
    [10, 11, 3, 1],  // Пробирка 7
    [10, 7, 9, 9],   // Пробирка 8
    [6, 2, 6, 11],   // Пробирка 9
    [4, 6, 9, 3],    // Пробирка 10
    [5, 3, 12, 1],   // Пробирка 11
    [],              // Пробирка 12 (пустая)
    []               // Пробирка 13 (пустая)
];

// Запуск решения
console.log('🧪 Головоломка "Сортировка жидкостей"');
console.log('=====================================');

const solver = new LiquidSorter(initialTubes);
solver.solve();
