# Glance creates widget click actions by reflection (actionRunCallback<T>()),
# so the shrinker must keep their no-argument constructors.
-keep class * implements androidx.glance.appwidget.action.ActionCallback {
    <init>();
}
