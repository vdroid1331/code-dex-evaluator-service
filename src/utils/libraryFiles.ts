// Files in the images of the languages, so that solutions find the same libraries as on LeetCode,
// without an import. A solution can still define or import something with the same name.

/** Python runs a module with this name each time it starts. Names in `builtins` are the last ones it looks for. */
export const SITE_CUSTOMIZE = `import builtins, string
import sortedcontainers

for module, names in (
    (sortedcontainers, ("SortedList", "SortedKeyList", "SortedSet", "SortedDict")),
    (string, ("ascii_letters", "ascii_lowercase", "ascii_uppercase")),
):
    for name in names:
        setattr(builtins, name, getattr(module, name))
`;

/** Loaded before each program, but the libraries only once a program uses them. */
export const NODE_LIBRARIES = `const structures = () => require("datastructures-js");
const libraries = {
    _: () => require("lodash"),
    // Older versions, which many solutions were written for, had { compare } as well
    PriorityQueue: () => class PriorityQueue extends structures().PriorityQueue {
        constructor(compare, values) {
            super(compare?.compare ?? compare, values);
        }
    },
};
for (const name of ["MinPriorityQueue", "MaxPriorityQueue", "Queue", "Deque", "Stack", "Heap", "MinHeap", "MaxHeap",
    "LinkedList", "DoublyLinkedList", "BinarySearchTree", "AvlTree"]) libraries[name] = () => structures()[name];

for (const [name, load] of Object.entries(libraries)) {
    const set = (value) => Object.defineProperty(globalThis, name, { value, writable: true, configurable: true });
    Object.defineProperty(globalThis, name, { get: () => (set(load()), globalThis[name]), set, configurable: true });
}
`;

/** A class without a package is found by all others without one. */
export const JAVA_PAIR = `import java.util.Objects;

public class Pair<K, V> implements java.io.Serializable {
    private final K key;
    private final V value;

    public Pair(K key, V value) {
        this.key = key;
        this.value = value;
    }

    public K getKey() { return key; }
    public V getValue() { return value; }

    @Override public int hashCode() { return Objects.hash(key, value); }
    @Override public boolean equals(Object other) {
        return other instanceof Pair<?, ?> pair && Objects.equals(key, pair.key) && Objects.equals(value, pair.value);
    }
    @Override public String toString() { return key + "=" + value; }
}
`;
/** For those that import it. */
export const JAVAFX_PAIR = `package javafx.util;\n\n${JAVA_PAIR}`;

/** Uses a bit of everything, so that the compiler loads what most solutions need. */
export const KOTLIN_WARMUP = `import java.util.*
import kotlin.math.*

sealed interface Shape { val name: String }
data class Circle(override val name: String, val radius: Double) : Shape
object Empty : Shape { override val name = "empty" }
enum class State { IDLE, BUSY }

class Box(private val limit: Int) {
    private val items = ArrayDeque<Shape>()
    private val counts = mutableMapOf<String, Int>()
    private var state = State.IDLE

    fun add(name: String): Int {
        items.addLast(Circle(name, max(1.0, name.length / 2.0)))
        while (items.size > limit) items.pollFirst()
        counts[name] = counts.getOrDefault(name, 0) + 1
        state = if (items.isEmpty()) State.IDLE else State.BUSY
        return items.size
    }

    fun names(): List<String> = items.map { it.name }.filter { it.isNotEmpty() }.sortedBy { it.length }
    fun isBusy() = when (state) { State.IDLE -> false; State.BUSY -> true }
}

fun main() {
    val box = Box(3)
    for (word in "one two three four".split(" ")) println(box.add(word))
    println("\${box.names().joinToString(",")} \${box.isBusy()}")
}
`;
